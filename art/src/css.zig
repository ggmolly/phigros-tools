//! the styles the cards use, read from the CSS values of their TSX. a style or a value that isn't here fails the card
const std = @import("std");
const Allocator = std.mem.Allocator;
const trim = std.mem.trim;

pub const Error = error{ BadCss, OutOfMemory };
pub const Rgba = @Vector(4, f32); // premultiplied, 0 to 255

pub fn float(whole: anytype) f32 {
    return @floatFromInt(whole);
}

// a number that may go without its unit, as 0 does
fn number(text: []const u8, unit: []const u8) Error!f32 {
    const digits = if (std.mem.endsWith(u8, text, unit)) text[0 .. text.len - unit.len] else text;
    return std.fmt.parseFloat(f32, digits) catch error.BadCss;
}

// the parts of a value, split where no parenthesis is open
const Parts = struct {
    rest: []const u8,
    by: u8,

    fn next(parts: *Parts) ?[]const u8 {
        const text = trim(u8, parts.rest, " ");
        if (text.len == 0) return null;
        var depth: usize = 0;
        for (text, 0..) |char, at| {
            if (char == '(') depth += 1;
            if (char == ')') depth -|= 1;
            if (char != parts.by or depth > 0) continue;
            parts.rest = text[at + 1 ..];
            return trim(u8, text[0..at], " ");
        }
        parts.rest = "";
        return text;
    }
};

// what is between the parentheses of `name(...)`
fn call(text: []const u8, name: []const u8) ?[]const u8 {
    if (!std.mem.startsWith(u8, text, name) or !std.mem.endsWith(u8, text, ")")) return null;
    const inner = text[name.len..];
    return if (inner[0] == '(') inner[1 .. inner.len - 1] else null;
}

fn rgba(text: []const u8) Error!Rgba {
    var v: [4]f32 = .{ 0, 0, 0, 255 };
    if (std.mem.eql(u8, text, "transparent")) return @splat(0);
    if (text.len > 3 and text[0] == '#') {
        const short = text.len < 7;
        const step: usize = if (short) 1 else 2;
        for (0..(text.len - 1) / step) |i| {
            if (i > 3) return error.BadCss;
            const hex = std.fmt.parseInt(u8, text[1 + i * step ..][0..step], 16) catch return error.BadCss;
            v[i] = @floatFromInt(if (short) hex * 17 else hex);
        }
    } else {
        var parts: Parts = .{ .rest = call(text, "rgba") orelse call(text, "rgb") orelse return error.BadCss, .by = ',' };
        var i: usize = 0;
        while (parts.next()) |part| : (i += 1) {
            if (i > 3) return error.BadCss;
            v[i] = try number(part, "") * @as(f32, if (i == 3) 255 else 1);
        }
    }
    const over = v[3] / 255;
    return .{ v[0] * over, v[1] * over, v[2] * over, v[3] };
}

// gives a type its reading from JSON, numbers being read as the text they're written with
fn Read(comptime T: type) type {
    return struct {
        fn parse(arena: Allocator, source: anytype, _: std.json.ParseOptions) std.json.ParseError(@TypeOf(source.*))!T {
            return switch (try source.nextAlloc(arena, .alloc_if_needed)) {
                inline .number, .allocated_number, .string, .allocated_string => |text| T.read(arena, text) catch |err| switch (err) {
                    error.BadCss => error.UnexpectedToken,
                    error.OutOfMemory => error.OutOfMemory,
                },
                else => error.UnexpectedToken,
            };
        }
    };
}

pub const Color = struct {
    v: Rgba,

    pub const jsonParse = Read(Color).parse;
    fn read(_: Allocator, text: []const u8) Error!Color {
        return .{ .v = try rgba(text) };
    }
};

/// a part of the box it's in, then pixels
pub const Length = struct {
    part: f32 = 0,
    px: f32 = 0,

    pub const jsonParse = Read(Length).parse;
    fn read(_: Allocator, text: []const u8) Error!Length {
        if (call(text, "calc")) |sum| {
            const at = std.mem.indexOf(u8, sum, "% - ") orelse return error.BadCss;
            return .{ .part = try number(sum[0..at], "") / 100, .px = -try number(sum[at + 4 ..], "px") };
        }
        if (std.mem.endsWith(u8, text, "%")) return .{ .part = try number(text, "%") / 100 };
        return .{ .px = try number(text, "px") };
    }

    pub fn of(length: Length, whole: f32) f32 {
        return length.part * whole + length.px;
    }
};

pub const Margin = struct {
    px: f32 = 0,
    auto: bool = false,

    pub const jsonParse = Read(Margin).parse;
    fn read(_: Allocator, text: []const u8) Error!Margin {
        return if (std.mem.eql(u8, text, "auto")) .{ .auto = true } else .{ .px = try number(text, "px") };
    }
};

pub const Padding = struct {
    y: f32 = 0,
    x: f32 = 0,

    pub const jsonParse = Read(Padding).parse;
    fn read(_: Allocator, text: []const u8) Error!Padding {
        var parts: Parts = .{ .rest = text, .by = ' ' };
        const y = try number(parts.next() orelse return error.BadCss, "px");
        return .{ .y = y, .x = if (parts.next()) |x| try number(x, "px") else y };
    }
};

pub const Border = struct {
    width: f32,
    color: Rgba,

    pub const jsonParse = Read(Border).parse;
    fn read(_: Allocator, text: []const u8) Error!Border {
        const at = std.mem.indexOf(u8, text, " solid ") orelse return error.BadCss;
        return .{ .width = try number(text[0..at], "px"), .color = try rgba(text[at + 7 ..]) };
    }
};

/// a glow around what it's on: the cards never move their shadows
pub const Shadow = struct {
    blur: f32,
    color: Rgba,

    pub const jsonParse = Read(Shadow).parse;
    fn read(_: Allocator, text: []const u8) Error!Shadow {
        const rest = if (std.mem.startsWith(u8, text, "0 0 ")) text[4..] else return error.BadCss;
        const at = std.mem.indexOfScalar(u8, rest, ' ') orelse return error.BadCss;
        return .{ .blur = try number(rest[0..at], "px"), .color = try rgba(rest[at + 1 ..]) };
    }
};

pub const Transform = union(enum) {
    lean: f32, // how far right a line goes for each pixel up
    flip,

    pub const jsonParse = Read(Transform).parse;
    fn read(_: Allocator, text: []const u8) Error!Transform {
        if (call(text, "skewX")) |angle| return .{ .lean = -@tan(std.math.degreesToRadians(try number(angle, "deg"))) };
        return if (std.mem.eql(u8, text, "scaleY(-1)")) .flip else error.BadCss;
    }
};

pub const Polygon = struct {
    points: [][2]Length,

    pub const jsonParse = Read(Polygon).parse;
    fn read(arena: Allocator, text: []const u8) Error!Polygon {
        var points: std.ArrayList([2]Length) = .empty;
        var parts: Parts = .{ .rest = call(text, "polygon") orelse return error.BadCss, .by = ',' };
        while (parts.next()) |point| {
            var xy: Parts = .{ .rest = point, .by = ' ' };
            const x = try Length.read(arena, xy.next() orelse return error.BadCss);
            try points.append(arena, .{ x, try Length.read(arena, xy.next() orelse return error.BadCss) });
        }
        return .{ .points = points.items };
    }
};

pub const Gradient = struct {
    shape: union(enum) {
        linear: f32, // its angle, 0 going up
        radial: struct { radius: [2]Length, center: [2]Length },
    },
    stops: []Stop,

    pub const Stop = struct { at: f32, color: Rgba };

    fn read(arena: Allocator, text: []const u8) Error!Gradient {
        const linear = call(text, "linear-gradient");
        var parts: Parts = .{ .rest = linear orelse call(text, "radial-gradient") orelse return error.BadCss, .by = ',' };
        const head = parts.next() orelse return error.BadCss;
        var gradient: Gradient = .{ .shape = .{ .linear = 0 }, .stops = &.{} };
        if (linear != null) {
            gradient.shape.linear = std.math.degreesToRadians(try number(head, "deg"));
        } else {
            var sizes: Parts = .{ .rest = head, .by = ' ' };
            var at: [5]Length = undefined;
            for (&at, 0..) |*length, i| {
                const part = sizes.next() orelse return error.BadCss;
                length.* = if (i == 2) .{} else try Length.read(arena, part); // the third one is the word "at"
            }
            gradient.shape = .{ .radial = .{ .radius = at[0..2].*, .center = at[3..5].* } };
        }
        var stops: std.ArrayList(Stop) = .empty;
        while (parts.next()) |part| {
            const placed = std.mem.endsWith(u8, part, "%");
            const cut = if (placed) std.mem.lastIndexOfScalar(u8, part, ' ') orelse return error.BadCss else part.len;
            try stops.append(arena, .{
                .at = if (placed) try number(part[cut + 1 ..], "%") / 100 else -1,
                .color = try rgba(trim(u8, part[0..cut], " ")),
            });
        }
        if (stops.items.len < 2) return error.BadCss;
        for (stops.items, 0..) |*stop, i| {
            if (stop.at < 0) stop.at = float(i) / float(stops.items.len - 1);
        }
        gradient.stops = stops.items;
        return gradient;
    }
};

/// a color, or gradients with the first one on top
pub const Fill = union(enum) {
    color: Rgba,
    gradients: []Gradient,

    pub const jsonParse = Read(Fill).parse;
    fn read(arena: Allocator, text: []const u8) Error!Fill {
        if (std.mem.indexOf(u8, text, "gradient(") == null) return .{ .color = try rgba(text) };
        var list: std.ArrayList(Gradient) = .empty;
        var parts: Parts = .{ .rest = text, .by = ',' };
        while (parts.next()) |part| try list.append(arena, try Gradient.read(arena, part));
        return .{ .gradients = list.items };
    }
};

pub const Align = enum { stretch, @"flex-start", center, @"flex-end", baseline };

pub const Style = struct {
    display: enum { block, flex } = .block,
    flexDirection: enum { row, column } = .row,
    flexWrap: enum { nowrap, wrap } = .nowrap,
    flex: f32 = 0,
    flexShrink: f32 = 1,
    gap: f32 = 0,
    alignItems: Align = .stretch,
    alignSelf: ?Align = null,
    justifyContent: enum { @"flex-start", center, @"flex-end", @"space-between" } = .@"flex-start",

    position: enum { static, relative, absolute } = .static,
    left: ?f32 = null,
    top: ?f32 = null,
    right: ?f32 = null,
    bottom: ?f32 = null,
    zIndex: i32 = 0,

    width: ?Length = null,
    height: ?Length = null,
    minWidth: ?f32 = null,
    maxWidth: f32 = std.math.inf(f32),
    marginTop: Margin = .{},
    marginBottom: Margin = .{},
    marginLeft: Margin = .{},
    marginRight: Margin = .{},
    padding: Padding = .{},
    paddingTop: ?f32 = null,
    paddingBottom: ?f32 = null,
    paddingLeft: ?f32 = null,
    paddingRight: ?f32 = null,

    background: ?Fill = null,
    backgroundColor: ?Color = null,
    backgroundImage: ?Fill = null,
    borderTop: ?Border = null,
    borderBottom: ?Border = null,
    borderLeft: ?Border = null,
    borderRadius: f32 = 0,
    boxShadow: ?Shadow = null,
    clipPath: ?Polygon = null,
    transform: ?Transform = null,
    opacity: f32 = 1,
    objectFit: enum { fill, cover } = .fill,

    overflow: enum { visible, hidden } = .visible,
    textOverflow: enum { clip, ellipsis } = .clip,
    lineClamp: ?usize = null,
    textAlign: enum { left, center, right } = .left,
    textDecoration: enum { none, @"line-through" } = .none,

    // what texts inherit
    color: ?Color = null,
    fontFamily: ?[]const u8 = null, // a card has one, and the code's (`text.zig` knows their files)
    fontSize: ?f32 = null,
    fontWeight: ?u16 = null,
    lineHeight: ?f32 = null,
    letterSpacing: ?f32 = null,
    whiteSpace: ?enum { normal, nowrap } = null,
    textShadow: ?Shadow = null,
};

/// how a text is written, from its own style and those around it
pub const Type = struct {
    color: Rgba = .{ 0, 0, 0, 255 },
    size: f32 = 16,
    weight: u16 = 400,
    mono: bool = false,
    line: ?f32 = null,
    spacing: f32 = 0,
    nowrap: bool = false,
    shadow: ?Shadow = null,

    pub fn with(from: Type, style: *const Style) Type {
        return .{
            .color = if (style.color) |color| color.v else from.color,
            .size = style.fontSize orelse from.size,
            .weight = style.fontWeight orelse from.weight,
            .mono = if (style.fontFamily) |family| std.mem.eql(u8, family, "JetBrains Mono") else from.mono,
            .line = style.lineHeight orelse from.line,
            .spacing = style.letterSpacing orelse from.spacing,
            .nowrap = if (style.whiteSpace) |space| space == .nowrap else from.nowrap,
            .shadow = style.textShadow orelse from.shadow,
        };
    }
};
