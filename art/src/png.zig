//! a card's pixels as a PNG file
const std = @import("std");
const c = @import("c");
const Allocator = std.mem.Allocator;

const LEVEL = 4;

fn chunk(out: *std.ArrayList(u8), name: *const [4]u8, size: usize) []u8 {
    out.appendSliceAssumeCapacity(&std.mem.toBytes(std.mem.nativeToBig(u32, @intCast(size))));
    out.appendSliceAssumeCapacity(name);
    return out.unusedCapacitySlice();
}

fn finish(out: *std.ArrayList(u8), size: usize) void {
    out.items.len += size;
    const crc = c.libdeflate_crc32(0, out.items[out.items.len - size - 4 ..].ptr, size + 4);
    out.appendSliceAssumeCapacity(&std.mem.toBytes(std.mem.nativeToBig(u32, crc)));
}

pub fn encode(arena: Allocator, pixels: []const [4]u8, width: usize, height: usize) ![]const u8 {
    for (pixels) |pixel| {
        if (pixel[3] != 255) return write(arena, pixels, width, height, 4);
    }
    return write(arena, pixels, width, height, 3);
}

fn write(arena: Allocator, pixels: []const [4]u8, width: usize, height: usize, comptime step: usize) ![]const u8 {
    // PNG's filters made the cards no smaller, for a third of the time: each line starts with the 0 of none
    const long = 1 + width * step;
    const lines = try arena.alloc(u8, long * height);
    for (0..height) |y| {
        const line = lines[y * long ..][0..long];
        line[0] = 0;
        for (pixels[y * width ..][0..width], 0..) |pixel, x| {
            const to = line[1 + x * step ..][0..step];
            to.* = pixel[0..step].*;
            if (step == 3 or pixel[3] == 0) continue;
            for (to[0..3]) |*one| one.* = @intCast((@as(u16, one.*) * 255 + pixel[3] / 2) / pixel[3]);
        }
    }

    const deflate = c.libdeflate_alloc_compressor(LEVEL) orelse return error.OutOfMemory;
    defer c.libdeflate_free_compressor(deflate);
    const most = c.libdeflate_zlib_compress_bound(deflate, lines.len);
    var out: std.ArrayList(u8) = try .initCapacity(arena, most + 128);
    out.appendSliceAssumeCapacity("\x89PNG\r\n\x1a\n");
    const head = chunk(&out, "IHDR", 13);
    std.mem.writeInt(u32, head[0..4], @intCast(width), .big);
    std.mem.writeInt(u32, head[4..8], @intCast(height), .big);
    head[8..13].* = .{ 8, if (step == 3) 2 else 6, 0, 0, 0 };
    finish(&out, 13);
    // its size is known once it's written
    const at = out.items.len;
    const size = c.libdeflate_zlib_compress(deflate, lines.ptr, lines.len, chunk(&out, "IDAT", 0).ptr, most);
    std.mem.writeInt(u32, out.items[at..][0..4], @intCast(size), .big);
    finish(&out, size);
    _ = chunk(&out, "IEND", 0);
    finish(&out, 0);
    return out.items;
}
