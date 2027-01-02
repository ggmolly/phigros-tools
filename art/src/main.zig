//! draws the site's cards: a tree of boxes, texts, images and icons in, a PNG out
//!
//!   art serve PORT IMAGES FONTS...   POST /draw on PORT
//!   art draw IMAGES FONTS...         one card, from stdin to stdout
//!
//! IMAGES holds the images the trees name, written by the app (server/cards/art.ts), FONTS are folders of fonts.
//! the parent opens the fonts and the port then forks the painters, which each draw one card at a time. one that
//! crashes or takes too long only loses its card: the parent forks another, which has the fonts already
const std = @import("std");
const text = @import("text.zig");
const layout = @import("layout.zig");
const paint = @import("paint.zig");
const png = @import("png.zig");
const Io = std.Io;
const Allocator = std.mem.Allocator;

extern "c" fn alarm(seconds: c_uint) c_uint;

const PAINTERS = 3;
const SECONDS = 5;
const MOST_PIXELS = 1600 * 6000;
const MOST_TREE = 4 << 20;

const Card = struct { width: usize, height: usize, card: layout.Node };

fn map(io: Io, dir: Io.Dir, name: []const u8) ![]align(std.heap.page_size_min) const u8 {
    const file = try dir.openFile(io, name, .{});
    defer file.close(io);
    return std.posix.mmap(null, @intCast(try file.length(io)), .{ .READ = true }, .{ .TYPE = .SHARED }, file.handle, 0);
}

const Painter = struct {
    io: Io,
    images: Io.Dir,
    fonts: text.Fonts,
    arena: std.heap.ArenaAllocator, // all of the card being drawn
    opened: std.ArrayList([]align(std.heap.page_size_min) const u8) = .empty,
    wrong: []const u8 = "", // the style that couldn't be read, up to where

    // an image's file is its width and height then its pixels
    fn image(context: *anyopaque, name: []const u8) !paint.Image {
        const painter: *Painter = @ptrCast(@alignCast(context));
        for (name) |char| {
            if (!std.ascii.isAlphanumeric(char) and char != '-') return error.BadImageName;
        }
        const data = try map(painter.io, painter.images, name);
        try painter.opened.append(painter.arena.allocator(), data);
        const head = std.mem.bytesAsSlice(u32, data[0..8]);
        const pixels = std.mem.bytesAsSlice(paint.Pixel, data[8..]);
        if (pixels.len != @as(usize, head[0]) * head[1]) return error.BadImage;
        return .{ .width = head[0], .height = head[1], .pixels = pixels };
    }

    /// what it returns lives until the next card
    fn draw(painter: *Painter, tree: []const u8) ![]const u8 {
        const arena = painter.arena.allocator();
        defer {
            for (painter.opened.items) |data| std.posix.munmap(data);
            painter.opened = .empty;
        }
        painter.wrong = "";
        var scanner: std.json.Scanner = .initCompleteInput(arena, tree);
        var asked = std.json.parseFromTokenSourceLeaky(Card, arena, &scanner, .{}) catch |err| {
            const read = tree[0..scanner.cursor];
            painter.wrong = read[std.mem.lastIndexOf(u8, read, "\"style\"") orelse 0 ..];
            return err;
        };
        const count = asked.width * asked.height;
        if (count == 0 or count > MOST_PIXELS) return error.BadSize;
        try (layout.Layout{ .arena = arena, .fonts = &painter.fonts }).card(&asked.card, @floatFromInt(asked.width), @floatFromInt(asked.height));
        const pixels = try arena.alloc(paint.Pixel, count);
        @memset(pixels, @splat(0));
        var canvas: paint.Canvas = .{
            .card = arena,
            .arena = .init(std.heap.page_allocator),
            .fonts = &painter.fonts,
            .pixels = pixels,
            .width = asked.width,
            .height = asked.height,
            .context = painter,
            .find = image,
        };
        defer canvas.arena.deinit();
        try canvas.draw(&asked.card, 0, 0);
        return png.encode(arena, pixels, asked.width, asked.height);
    }

    fn answer(painter: *Painter, stream: Io.net.Stream) !void {
        var in_buffer: [16 << 10]u8 = undefined;
        var out_buffer: [16 << 10]u8 = undefined;
        var body_buffer: [16 << 10]u8 = undefined;
        var in = stream.reader(painter.io, &in_buffer);
        var out = stream.writer(painter.io, &out_buffer);
        var server: std.http.Server = .init(&in.interface, &out.interface);
        var request = try server.receiveHead();
        if (!std.mem.eql(u8, request.head.target, "/draw") or request.head.method != .POST) {
            const up = std.mem.eql(u8, request.head.target, "/health");
            return request.respond("", .{ .status = if (up) .ok else .not_found, .keep_alive = false });
        }
        const tree = try (try request.readerExpectContinue(&body_buffer)).allocRemaining(painter.arena.allocator(), .limited(MOST_TREE));
        const card = painter.draw(tree) catch |err| {
            const why = try std.fmt.allocPrint(painter.arena.allocator(), "{t} {s}", .{ err, painter.wrong });
            std.log.err("a card failed: {s}", .{why});
            return request.respond(why, .{ .status = .unprocessable_entity, .keep_alive = false });
        };
        try request.respond(card, .{ .keep_alive = false, .extra_headers = &.{.{ .name = "content-type", .value = "image/png" }} });
    }

    fn serve(painter: *Painter, server: *Io.net.Server) noreturn {
        while (true) {
            const stream = server.accept(painter.io) catch continue;
            _ = alarm(SECONDS); // nothing catches it: it ends the process
            painter.answer(stream) catch |err| std.log.err("a request failed: {t}", .{err});
            stream.close(painter.io);
            _ = alarm(0);
            _ = painter.arena.reset(.free_all);
        }
    }
};

const Folders = struct {
    io: Io,
    paths: []const [:0]const u8,

    fn find(folders: Folders, name: []const u8) anyerror![]const u8 {
        for (folders.paths) |path| {
            const dir = try Io.Dir.cwd().openDir(folders.io, path, .{});
            defer dir.close(folders.io);
            return map(folders.io, dir, name) catch |err| if (err == error.FileNotFound) continue else return err;
        }
        std.log.err("no font {s}", .{name});
        return error.FileNotFound;
    }
};

fn stop(_: std.posix.SIG) callconv(.c) void {
    std.c._exit(0);
}

pub fn main(init: std.process.Init) !void {
    const io = init.io;
    const args = try init.minimal.args.toSlice(init.arena.allocator());
    const serves = args.len > 4 and std.mem.eql(u8, args[1], "serve");
    if (!serves and !(args.len > 3 and std.mem.eql(u8, args[1], "draw"))) return error.Usage;
    const folders = args[if (serves) 3 else 2..];

    const painter = try init.arena.allocator().create(Painter);
    painter.* = .{
        .io = io,
        .images = try Io.Dir.cwd().openDir(io, folders[0], .{}),
        .fonts = try .init(std.heap.c_allocator, Folders{ .io = io, .paths = folders[1..] }, Folders.find),
        .arena = .init(std.heap.page_allocator),
    };
    if (!serves) {
        var buffer: [16 << 10]u8 = undefined;
        var in = Io.File.stdin().reader(io, &buffer);
        const tree = try in.interface.allocRemaining(init.arena.allocator(), .limited(MOST_TREE));
        return Io.File.stdout().writeStreamingAll(io, try painter.draw(tree));
    }

    const address: Io.net.IpAddress = try .parse("0.0.0.0", try std.fmt.parseInt(u16, args[2], 10));
    var server = try address.listen(io, .{ .reuse_address = true });
    // the first process of a container only hears the signals it asks for
    std.posix.sigaction(.TERM, &.{ .handler = .{ .handler = stop }, .mask = std.posix.sigemptyset(), .flags = 0 }, null);
    var running: usize = 0;
    while (true) {
        while (running < PAINTERS) : (running += 1) {
            const pid = std.c.fork();
            if (pid < 0) return error.Fork;
            if (pid > 0) continue;
            _ = try std.posix.prctl(.SET_PDEATHSIG, .{@backingInt(std.posix.SIG.KILL)});
            painter.serve(&server);
        }
        var status: c_int = 0;
        const pid = std.c.waitpid(-1, &status, 0);
        std.log.err("painter {d} ended with {d}", .{ pid, status });
        running -= 1;
    }
}
