//! draws a card whose nodes have their place. pixels are premultiplied RGBA, mixed as browsers do
const std = @import("std");
const c = @import("c");
const css = @import("css.zig");
const float = css.float;
const text = @import("text.zig");
const Path = @import("path.zig").Path;
const svg = @import("path.zig").svg;
const layout = @import("layout.zig");
const Node = layout.Node;
const Allocator = std.mem.Allocator;

pub const Pixel = [4]u8;
const Mixed = @Vector(4, u16);
pub const Image = struct { width: usize, height: usize, pixels: []const Pixel };
const Box = struct { x: f32, y: f32, w: f32, h: f32 };

fn part(a: anytype) @TypeOf(a) {
    const wide = @typeInfo(@TypeOf(a)) == .vector;
    const half: @TypeOf(a) = if (wide) @splat(128) else 128;
    const eight: if (wide) @Vector(4, u4) else u4 = if (wide) @splat(8) else 8;
    const sum = a +% half;
    return (sum +% (sum >> eight)) >> eight; // a / 255, rounded
}

fn mixed(color: css.Rgba) Mixed {
    return @intFromFloat(@round(color));
}

const Ramp = struct {
    colors: [1025]Mixed,
    from: @Vector(2, f32),
    by: @Vector(2, f32),
    round: bool,

    fn init(gradient: css.Gradient, box: Box) Ramp {
        var ramp: Ramp = undefined;
        switch (gradient.shape) {
            .linear => |angle| {
                const way: @Vector(2, f32) = .{ @sin(angle), -@cos(angle) };
                const long = @abs(box.w * way[0]) + @abs(box.h * way[1]);
                ramp.round = false;
                ramp.by = way / @as(@Vector(2, f32), @splat(long));
                ramp.from = @Vector(2, f32){ box.x + box.w / 2, box.y + box.h / 2 } - way * @as(@Vector(2, f32), @splat(long / 2));
            },
            .radial => |radial| {
                ramp.round = true;
                ramp.by = .{ 1 / radial.radius[0].of(box.w), 1 / radial.radius[1].of(box.h) };
                ramp.from = .{ box.x + radial.center[0].of(box.w), box.y + radial.center[1].of(box.h) };
            },
        }
        var next: usize = 1;
        for (&ramp.colors, 0..) |*color, i| {
            const t = float(i) / 1024;
            while (next + 1 < gradient.stops.len and gradient.stops[next].at < t) next += 1;
            const a = gradient.stops[next - 1];
            const b = gradient.stops[next];
            const k: css.Rgba = @splat(std.math.clamp((t - a.at) / @max(b.at - a.at, 1e-6), 0, 1));
            color.* = mixed(a.color + (b.color - a.color) * k);
        }
        return ramp;
    }

    fn at(ramp: *const Ramp, x: usize, y: usize) Mixed {
        const p = (@Vector(2, f32){ float(x) + 0.5, float(y) + 0.5 } - ramp.from) * ramp.by;
        const t = if (ramp.round) @sqrt(@reduce(.Add, p * p)) else p[0] + p[1];
        return ramp.colors[@intFromFloat(std.math.clamp(t, 0, 1) * 1024)];
    }
};

// an image at the size it's drawn
const Fitted = struct {
    x: i32,
    y: i32,
    width: usize,
    height: usize,
    flip: bool,
    pixels: []const Pixel,

    fn at(image: *const Fitted, x: usize, y: usize) Mixed {
        const row: usize = @intCast(@as(i32, @intCast(y)) - image.y);
        const column: usize = @intCast(@as(i32, @intCast(x)) - image.x);
        return image.pixels[(if (image.flip) image.height - 1 - row else row) * image.width + column];
    }
};

const Plain = struct {
    color: Mixed,

    fn at(plain: *const Plain, _: usize, _: usize) Mixed {
        return plain.color;
    }
};

const Source = union(enum) { plain: Plain, ramp: *const Ramp, image: Fitted };

fn plainly(color: css.Rgba) Source {
    return .{ .plain = .{ .color = mixed(color) } };
}

// how much of each pixel of a box shows
const Mask = struct {
    x: i32,
    y: i32,
    width: usize,
    height: usize,
    shown: []u8,

    fn init(arena: Allocator, box: Box, margin: f32) !Mask {
        const x: i32 = @intFromFloat(@floor(box.x - margin));
        const y: i32 = @intFromFloat(@floor(box.y - margin));
        const width: usize = @intCast(@as(i32, @intFromFloat(@ceil(box.x + box.w + margin))) - x);
        const height: usize = @intCast(@as(i32, @intFromFloat(@ceil(box.y + box.h + margin))) - y);
        const shown = try arena.alloc(u8, width * height);
        @memset(shown, 0);
        return .{ .x = x, .y = y, .width = width, .height = height, .shown = shown };
    }

    fn index(mask: *const Mask, x: i32, y: i32) ?usize {
        const column = x - mask.x;
        const row = y - mask.y;
        if (column < 0 or row < 0 or column >= mask.width or row >= mask.height) return null;
        return @as(usize, @intCast(row)) * mask.width + @as(usize, @intCast(column));
    }

    fn at(mask: *const Mask, x: i32, y: i32) u8 {
        return if (mask.index(x, y)) |i| mask.shown[i] else 0;
    }

    fn blur(mask: *Mask, arena: Allocator, spread: f32) !void {
        const sigma = spread / 2;
        const reach: usize = @intFromFloat(@ceil(sigma * 3));
        const weights = try arena.alloc(f32, 2 * reach + 1);
        var sum: f32 = 0;
        for (weights, 0..) |*weight, i| {
            const d = (float(i) - float(reach)) / sigma;
            weight.* = @exp(-d * d / 2);
            sum += weight.*;
        }
        const line = try arena.alloc(f32, @max(mask.width, mask.height) + 2 * reach);
        for ([_]bool{ true, false }) |across| {
            const long, const many, const step, const next = if (across) .{ mask.width, mask.height, 1, mask.width } else .{ mask.height, mask.width, mask.width, 1 };
            for (0..many) |k| {
                @memset(line, 0);
                for (0..long) |i| line[reach + i] = @floatFromInt(mask.shown[k * next + i * step]);
                for (0..long) |i| {
                    var total: f32 = 0;
                    for (weights, line[i..][0..weights.len]) |weight, value| total += weight * value;
                    mask.shown[k * next + i * step] = @intFromFloat(@round(total / sum));
                }
            }
        }
    }
};

// when a box is painted among the others of its parent: as in CSS, one that's positioned covers those that aren't
fn layer(s: *const css.Style) usize {
    if (s.zIndex != 0) return if (s.zIndex < 0) 0 else 3;
    return if (s.position == .static) 1 else 2;
}

pub const Canvas = struct {
    card: Allocator, // what lives until the card is drawn
    arena: std.heap.ArenaAllocator, // what one node needs to be drawn
    fonts: *text.Fonts,
    pixels: []Pixel,
    width: usize,
    height: usize,
    clip: ?*const Mask = null,
    context: *anyopaque,
    find: *const fn (*anyopaque, []const u8) anyerror!Image,

    fn put(v: *Canvas, x: usize, y: usize, count: usize, coverage: anytype, source: *const Source) void {
        const row = v.pixels[y * v.width + x ..][0..count];
        switch (source.*) {
            inline else => |from| for (row, 0..) |*pixel, i| {
                var shown: u16 = if (@TypeOf(coverage) == u8) coverage else coverage[i];
                if (v.clip) |clip| shown = part(shown * clip.at(@intCast(x + i), @intCast(y)));
                if (shown == 0) continue;
                const color = from.at(x + i, y);
                if (shown == 255 and color[3] == 255) {
                    pixel.* = @as(@Vector(4, u8), @truncate(color));
                    continue;
                }
                const over = part(color *% @as(Mixed, @splat(shown)));
                const under: Mixed = pixel.*;
                pixel.* = @as(@Vector(4, u8), @truncate(over +% part(under *% @as(Mixed, @splat(255 - over[3])))));
            },
        }
    }

    const Job = struct { canvas: *Canvas, source: ?*const Source, mask: ?*Mask };

    fn spans(y: c_int, count: c_int, list: [*c]const c.FT_Span, user: ?*anyopaque) callconv(.c) void {
        const job: *const Job = @ptrCast(@alignCast(user.?));
        for (list[0..@intCast(count)]) |span| {
            if (job.source) |source| job.canvas.put(@intCast(span.x), @intCast(y), span.len, @as(u8, span.coverage), source);
            const mask = job.mask orelse continue;
            for (0..span.len) |i| {
                const x = span.x + @as(i32, @intCast(i));
                const shown: u16 = if (job.canvas.clip) |clip| part(@as(u16, span.coverage) * clip.at(x, y)) else span.coverage;
                mask.shown[@as(usize, @intCast(y - mask.y)) * mask.width + @as(usize, @intCast(x - mask.x))] = @intCast(shown);
            }
        }
    }

    fn raster(v: *Canvas, shape: c.FT_Outline, source: ?*const Source, mask: ?*Mask) !void {
        var outline = shape;
        if (outline.n_points == 0) return;
        const job: Job = .{ .canvas = v, .source = source, .mask = mask };
        var params = std.mem.zeroes(c.FT_Raster_Params);
        params.flags = c.FT_RASTER_FLAG_AA | c.FT_RASTER_FLAG_DIRECT | c.FT_RASTER_FLAG_CLIP;
        params.gray_spans = spans;
        params.user = @constCast(&job);
        params.clip_box = if (mask) |m| .{ .xMin = m.x, .yMin = m.y, .xMax = m.x + @as(c_long, @intCast(m.width)), .yMax = m.y + @as(c_long, @intCast(m.height)) } else .{
            .xMin = 0,
            .yMin = 0,
            .xMax = @intCast(v.width),
            .yMax = @intCast(v.height),
        };
        if (c.FT_Outline_Render(v.fonts.library, &outline, &params) != 0) return error.FreeType;
    }

    // the image in its box, each pixel the mean of those it covers. one drawn at its own size is used as it is
    fn fit(v: *Canvas, image: Image, box: Box, cover: bool, flip: bool) !Fitted {
        const arena = v.arena.allocator();
        const own: @Vector(2, f32) = .{ float(image.width), float(image.height) };
        const size: @Vector(2, f32) = .{ box.w, box.h };
        const scale: @Vector(2, f32) = if (cover) @splat(@reduce(.Max, size / own)) else size / own;
        const seen = size / scale;
        const from = (own - seen) / @as(@Vector(2, f32), @splat(2));
        const width: usize = @intFromFloat(box.w);
        const height: usize = @intFromFloat(box.h);
        var fitted: Fitted = .{ .x = @intFromFloat(box.x), .y = @intFromFloat(box.y), .width = width, .height = height, .flip = flip, .pixels = image.pixels };
        if (width == image.width and height == image.height and @reduce(.And, seen == own)) return fitted;

        const columns = try Weights.init(arena, width, image.width, from[0], seen[0]);
        const rows = try Weights.init(arena, height, image.height, from[1], seen[1]);
        const middle = try arena.alloc(@Vector(4, f32), width * image.height);
        const first = rows.starts[0];
        const last = rows.starts[height - 1] + rows.count;
        for (first..last) |row| {
            const line = image.pixels[row * image.width ..][0..image.width];
            for (0..width) |column| {
                var sum: @Vector(4, f32) = @splat(0);
                for (columns.of(column), line[columns.starts[column]..][0..columns.count]) |weight, pixel| {
                    sum += @as(@Vector(4, f32), @floatFromInt(@as(@Vector(4, u8), pixel))) * @as(@Vector(4, f32), @splat(weight));
                }
                middle[row * width + column] = sum;
            }
        }
        const made = try arena.alloc(Pixel, width * height);
        for (0..height) |row| for (0..width) |column| {
            var sum: @Vector(4, f32) = @splat(0.5);
            for (rows.of(row), 0..) |weight, i| sum += middle[(rows.starts[row] + i) * width + column] * @as(@Vector(4, f32), @splat(weight));
            made[row * width + column] = @as(@Vector(4, u8), @intFromFloat(@min(sum, @as(@Vector(4, f32), @splat(255)))));
        };
        fitted.pixels = made;
        return fitted;
    }

    // a rectangle without what's off the card, as much of each pixel as `shown` tells
    fn block(v: *Canvas, x: i32, y: i32, width: usize, shown: []const u8, color: css.Rgba) void {
        const before: usize = @intCast(@max(0, -x));
        const after = @min(width, @as(usize, @intCast(@max(0, @as(i32, @intCast(v.width)) - x))));
        if (after <= before) return;
        const left: usize = @intCast(@max(0, x));
        for (0..shown.len / width) |row| {
            const top = y + @as(i32, @intCast(row));
            if (top < 0 or top >= v.height) continue;
            v.put(left, @intCast(top), after - before, shown[row * width ..][before..after], &plainly(color));
        }
    }

    fn fill(v: *Canvas, path: *const Path, background: css.Fill, box: Box, opacity: f32) !void {
        switch (background) {
            .color => |color| if (color[3] > 0) try v.raster(path.outline(), &plainly(color * @as(css.Rgba, @splat(opacity))), null),
            .gradients => |list| for (0..list.len) |i| {
                if (opacity != 1) return error.BadOpacity;
                const ramp: Ramp = .init(list[list.len - 1 - i], box);
                try v.raster(path.outline(), &.{ .ramp = &ramp }, null);
            },
        }
    }

    fn back(v: *Canvas, s: *const css.Style, box: Box) !void {
        const arena = v.arena.allocator();
        const lean = if (s.transform) |transform| switch (transform) {
            .lean => |lean| lean,
            .flip => 0,
        } else 0;
        // a line from `top` to `bottom` of the box, which leans around its middle
        const slab = struct {
            fn of(a: Allocator, b: Box, slope: f32, left: f32, right: f32, top: f32, bottom: f32) !Path {
                var path: Path = .{ .arena = a };
                const up = slope * (b.h / 2 - top);
                const down = slope * (b.h / 2 - bottom);
                try path.polygon(&.{
                    .{ b.x + left + up, b.y + top },       .{ b.x + right + up, b.y + top },
                    .{ b.x + right + down, b.y + bottom }, .{ b.x + left + down, b.y + bottom },
                });
                return path;
            }
        }.of;
        var path: Path = .{ .arena = arena };
        if (s.borderRadius > 0) try path.rounded(box.x, box.y, box.w, box.h, s.borderRadius) else path = try slab(arena, box, lean, 0, box.w, 0, box.h);
        if (s.boxShadow) |shadow| {
            var mask: Mask = try .init(arena, box, shadow.blur * 1.5);
            try v.raster(path.outline(), null, &mask);
            const inside = try arena.dupe(u8, mask.shown);
            try mask.blur(arena, shadow.blur);
            for (mask.shown, inside) |*shown, hidden| shown.* = @intCast(part(@as(u16, shown.*) * (255 - hidden)));
            v.block(mask.x, mask.y, mask.width, mask.shown, shadow.color);
        }
        if (s.backgroundColor) |color| try v.fill(&path, .{ .color = color.v }, box, s.opacity);
        if (s.backgroundImage orelse s.background) |background| try v.fill(&path, background, box, s.opacity);
        if (s.borderTop) |border| try v.fill(&try slab(arena, box, lean, 0, box.w, 0, border.width), .{ .color = border.color }, box, 1);
        if (s.borderBottom) |border| try v.fill(&try slab(arena, box, lean, 0, box.w, box.h - border.width, box.h), .{ .color = border.color }, box, 1);
        if (s.borderLeft) |border| try v.fill(&try slab(arena, box, lean, 0, border.width, 0, box.h), .{ .color = border.color }, box, 1);
    }

    // the glyphs of a line on the card, or in the mask its shadow is made from
    fn stamp(v: *Canvas, glyphs: []const text.Glyph, x: f32, y: f32, written: css.Type, into: ?*Mask) !void {
        var pen = x;
        for (glyphs) |glyph| {
            const quarters: i32 = @intFromFloat(@round((pen + glyph.x) * 4));
            pen += glyph.advance;
            const bitmap = try v.fonts.bitmap(glyph, written.size, @intCast(@mod(quarters, 4)));
            if (bitmap.width == 0) continue;
            const left = @divFloor(quarters, 4) + bitmap.left;
            const top = @as(i32, @intFromFloat(@round(y + glyph.y))) + bitmap.top;
            const mask = into orelse {
                v.block(left, top, bitmap.width, bitmap.pixels, written.color);
                continue;
            };
            for (bitmap.pixels, 0..) |shown, i| {
                const to = mask.index(left + @as(i32, @intCast(i % bitmap.width)), top + @as(i32, @intCast(i / bitmap.width))) orelse continue;
                mask.shown[to] = @max(mask.shown[to], shown);
            }
        }
    }

    fn write(v: *Canvas, n: *const Node, box: Box) !void {
        const s = &n.style;
        const around = layout.insets(s);
        const written = n.made.written;
        var y = box.y + around.top;
        const tall, const base = v.fonts.line(written);
        for (n.made.lines) |line| {
            const spare = box.w - around.left - around.right - line.width;
            const x = box.x + around.left + switch (s.textAlign) {
                .left => 0,
                .center => spare / 2,
                .right => spare,
            };
            if (written.shadow) |shadow| {
                var mask: Mask = try .init(v.arena.allocator(), .{ .x = x, .y = y, .w = line.width, .h = tall }, shadow.blur * 1.5 + written.size);
                try v.stamp(line.glyphs, x, y + base, written, &mask);
                try mask.blur(v.arena.allocator(), shadow.blur);
                v.block(mask.x, mask.y, mask.width, mask.shown, shadow.color);
            }
            try v.stamp(line.glyphs, x, y + base, written, null);
            if (s.textDecoration == .@"line-through") {
                const strike = v.fonts.faces[text.Fonts.primary(written)].strike;
                const thick = @max(1, @round(strike[1] * written.size));
                const top = @round(y + base - strike[0] * written.size);
                var path: Path = .{ .arena = v.arena.allocator() };
                try path.polygon(&.{ .{ x, top }, .{ x + line.width, top }, .{ x + line.width, top + thick }, .{ x, top + thick } });
                try v.fill(&path, .{ .color = written.color }, box, 1);
            }
            y += tall;
        }
    }

    pub fn draw(v: *Canvas, n: *const Node, x: f32, y: f32) anyerror!void {
        const s = &n.style;
        // only a plain background fades
        if (s.opacity != 1 and (n.text != null or n.image != null or n.icon != null or n.children.len > 0)) return error.BadOpacity;
        const left = x + n.made.x;
        const top = y + n.made.y;
        // whole pixels, so edges are sharp
        const box: Box = .{
            .x = @round(left),
            .y = @round(top),
            .w = @round(left + n.made.w) - @round(left),
            .h = @round(top + n.made.h) - @round(top),
        };
        const outer = v.clip;
        defer v.clip = outer;
        var mask: Mask = undefined;
        if (s.clipPath) |polygon| {
            mask = try .init(v.card, box, 0);
            const points = try v.arena.allocator().alloc(@Vector(2, f32), polygon.points.len);
            for (points, polygon.points) |*p, at| p.* = .{ box.x + at[0].of(box.w), box.y + at[1].of(box.h) };
            var path: Path = .{ .arena = v.arena.allocator() };
            try path.polygon(points);
            try v.raster(path.outline(), null, &mask);
            v.clip = &mask;
        }

        try v.back(s, box);
        if (n.image) |name| if (box.w > 0 and box.h > 0) {
            const fitted = try v.fit(try v.find(v.context, name), box, s.objectFit == .cover, s.transform != null and s.transform.? == .flip);
            var path: Path = .{ .arena = v.arena.allocator() };
            try path.rounded(box.x, box.y, box.w, box.h, s.borderRadius);
            try v.raster(path.outline(), &.{ .image = fitted }, null);
        };
        if (n.icon) |icon| for (icon.paths) |line| {
            const path = try svg(v.arena.allocator(), line.d, icon.viewBox, box.x, box.y, box.w, box.h);
            if (line.fill) |color| try v.raster(path.outline(), &plainly(color.v), null);
            if (line.stroke) |color| try v.raster(try path.stroked(v.fonts.library, line.strokeWidth * box.w / icon.viewBox[2], line.round), &plainly(color.v), null);
        };
        try v.write(n, box);
        _ = v.arena.reset(.retain_capacity);

        for (0..4) |now| for (n.children) |*child| {
            if (layer(&child.style) == now) try v.draw(child, left, top);
        };
    }
};

// what each pixel of a line takes from the pixels of the image's
const Weights = struct {
    starts: []usize,
    weights: []f32,
    count: usize,

    fn init(arena: Allocator, size: usize, own: usize, from: f32, seen: f32) !Weights {
        const scale = seen / float(size);
        const reach = @max(1, scale);
        const count = @min(own, @as(usize, @intFromFloat(@ceil(reach * 2))) + 1);
        const made: Weights = .{ .starts = try arena.alloc(usize, size), .weights = try arena.alloc(f32, size * count), .count = count };
        for (made.starts, 0..) |*start, i| {
            const center = from + (float(i) + 0.5) * scale;
            start.* = @min(own - count, @as(usize, @intFromFloat(@max(0, @floor(center - reach + 0.5)))));
            const weights = made.weights[i * count ..][0..count];
            var sum: f32 = 0;
            for (weights, 0..) |*weight, k| {
                weight.* = @max(0, 1 - @abs(float(start.* + k) + 0.5 - center) / reach);
                sum += weight.*;
            }
            for (weights) |*weight| weight.* /= sum;
        }
        return made;
    }

    fn of(w: *const Weights, i: usize) []const f32 {
        return w.weights[i * w.count ..][0..w.count];
    }
};
