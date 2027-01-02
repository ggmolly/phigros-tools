//! shapes as FreeType outlines, which it fills with smooth edges: boxes, polygons, circles and the paths of SVG icons
const std = @import("std");
const c = @import("c");
const Allocator = std.mem.Allocator;

pub const Error = error{ BadPath, OutOfMemory, FreeType };
const Point = @Vector(2, f32);
const ROUND = 0.5522847; // how far the handles of a quarter of circle are

fn vector(p: Point) c.FT_Vector {
    return .{ .x = @intFromFloat(@round(p[0] * 64)), .y = @intFromFloat(@round(p[1] * 64)) };
}

pub const Path = struct {
    arena: Allocator,
    points: std.ArrayList(c.FT_Vector) = .empty,
    tags: std.ArrayList(u8) = .empty,
    ends: std.ArrayList(c_ushort) = .empty,
    open: std.ArrayList(bool) = .empty,

    fn add(path: *Path, p: Point, tag: u8) Error!void {
        try path.points.append(path.arena, vector(p));
        try path.tags.append(path.arena, tag);
    }

    pub fn line(path: *Path, p: Point) Error!void {
        try path.add(p, c.FT_CURVE_TAG_ON);
    }

    pub fn cubic(path: *Path, a: Point, b: Point, p: Point) Error!void {
        try path.add(a, c.FT_CURVE_TAG_CUBIC);
        try path.add(b, c.FT_CURVE_TAG_CUBIC);
        try path.line(p);
    }

    /// ends the contour made of the points since the last one
    pub fn end(path: *Path, open: bool) Error!void {
        const start = if (path.ends.items.len == 0) 0 else path.ends.items[path.ends.items.len - 1] + 1;
        if (path.points.items.len == start) return;
        try path.ends.append(path.arena, @intCast(path.points.items.len - 1));
        try path.open.append(path.arena, open);
    }

    pub fn polygon(path: *Path, points: []const Point) Error!void {
        for (points) |p| try path.line(p);
        try path.end(false);
    }

    pub fn rounded(path: *Path, x: f32, y: f32, w: f32, h: f32, radius: f32) Error!void {
        const r = @min(radius, @min(w, h) / 2);
        const k = r * (1 - ROUND);
        try path.line(.{ x + r, y });
        try path.line(.{ x + w - r, y });
        try path.cubic(.{ x + w - k, y }, .{ x + w, y + k }, .{ x + w, y + r });
        try path.line(.{ x + w, y + h - r });
        try path.cubic(.{ x + w, y + h - k }, .{ x + w - k, y + h }, .{ x + w - r, y + h });
        try path.line(.{ x + r, y + h });
        try path.cubic(.{ x + k, y + h }, .{ x, y + h - k }, .{ x, y + h - r });
        try path.line(.{ x, y + r });
        try path.cubic(.{ x, y + k }, .{ x + k, y }, .{ x + r, y });
        try path.end(false);
    }

    pub fn outline(path: *const Path) c.FT_Outline {
        return .{
            .n_contours = @intCast(path.ends.items.len),
            .n_points = @intCast(path.points.items.len),
            .points = path.points.items.ptr,
            .tags = path.tags.items.ptr,
            .contours = path.ends.items.ptr,
            .flags = 0,
        };
    }

    /// the outline of its line drawn with a pen that wide
    pub fn stroked(path: *const Path, library: c.FT_Library, width: f32, round: bool) Error!c.FT_Outline {
        var stroker: c.FT_Stroker = null;
        if (c.FT_Stroker_New(library, &stroker) != 0) return error.FreeType;
        defer c.FT_Stroker_Done(stroker);
        const cap: c_uint = @intCast(if (round) c.FT_STROKER_LINECAP_ROUND else c.FT_STROKER_LINECAP_BUTT);
        // the cards' lines are round where they turn, whatever their ends
        c.FT_Stroker_Set(stroker, @intFromFloat(width * 32), cap, @intCast(c.FT_STROKER_LINEJOIN_ROUND), 0);
        const points = path.points.items;
        var start: usize = 0;
        for (path.ends.items, path.open.items) |last, open| {
            _ = c.FT_Stroker_BeginSubPath(stroker, &points[start], @intFromBool(open));
            var i = start + 1;
            while (i <= last) {
                if (path.tags.items[i] == c.FT_CURVE_TAG_ON) {
                    _ = c.FT_Stroker_LineTo(stroker, &points[i]);
                    i += 1;
                } else {
                    _ = c.FT_Stroker_CubicTo(stroker, &points[i], &points[i + 1], &points[i + 2]);
                    i += 3;
                }
            }
            _ = c.FT_Stroker_EndSubPath(stroker);
            start = last + 1;
        }
        var count: c.FT_UInt = 0;
        var contours: c.FT_UInt = 0;
        if (c.FT_Stroker_GetCounts(stroker, &count, &contours) != 0) return error.FreeType;
        var made: c.FT_Outline = .{
            .n_contours = 0,
            .n_points = 0,
            .points = (try path.arena.alloc(c.FT_Vector, count)).ptr,
            .tags = (try path.arena.alloc(u8, count)).ptr,
            .contours = (try path.arena.alloc(c_ushort, contours)).ptr,
            .flags = 0,
        };
        c.FT_Stroker_Export(stroker, &made);
        return made;
    }
};

// reads the `d` of an SVG path, each point moved by `offset` then scaled
const Reader = struct {
    path: *Path,
    text: []const u8,
    at: usize = 0,
    offset: Point,
    scale: Point,
    pen: Point = .{ 0, 0 },
    start: Point = .{ 0, 0 },
    handle: ?Point = null, // the last curve's second handle, which S mirrors
    drawing: bool = false,

    fn skip(r: *Reader) void {
        while (r.at < r.text.len and (r.text[r.at] == ' ' or r.text[r.at] == ',' or r.text[r.at] == '\n')) r.at += 1;
    }

    fn number(r: *Reader) Error!f32 {
        r.skip();
        const from = r.at;
        var dot = false;
        while (r.at < r.text.len) : (r.at += 1) switch (r.text[r.at]) {
            '0'...'9' => {},
            '-', '+' => if (r.at > from and r.text[r.at - 1] != 'e') break,
            '.' => if (dot) break else {
                dot = true;
            },
            'e' => {},
            else => break,
        };
        return std.fmt.parseFloat(f32, r.text[from..r.at]) catch error.BadPath;
    }

    fn flag(r: *Reader) Error!bool {
        r.skip();
        if (r.at == r.text.len) return error.BadPath;
        r.at += 1;
        return r.text[r.at - 1] == '1';
    }

    fn point(r: *Reader, from: Point) Error!Point {
        const x = try r.number();
        return from + Point{ x, try r.number() };
    }

    fn placed(r: *const Reader, p: Point) Point {
        return (p - r.offset) * r.scale;
    }

    fn begin(r: *Reader) Error!void {
        if (!r.drawing) try r.path.line(r.placed(r.pen));
        r.drawing = true;
    }

    fn lineTo(r: *Reader, p: Point) Error!void {
        try r.begin();
        try r.path.line(r.placed(p));
        r.pen = p;
    }

    fn curveTo(r: *Reader, a: Point, b: Point, p: Point) Error!void {
        try r.begin();
        try r.path.cubic(r.placed(a), r.placed(b), r.placed(p));
        r.pen = p;
        r.handle = b;
    }

    // SVG's own way from an arc's two ends to its center, then a curve for each quarter of turn
    fn arcTo(r: *Reader, radius: Point, turn: f32, large: bool, sweep: bool, p: Point) Error!void {
        const from = r.pen;
        if (radius[0] == 0 or radius[1] == 0 or @reduce(.And, from == p)) return r.lineTo(p);
        const sin = @sin(turn);
        const cos = @cos(turn);
        const half = (from - p) / @as(Point, @splat(2));
        const a: Point = .{ cos * half[0] + sin * half[1], cos * half[1] - sin * half[0] };
        const ratio = (a[0] * a[0]) / (radius[0] * radius[0]) + (a[1] * a[1]) / (radius[1] * radius[1]);
        const radii = radius * @as(Point, @splat(@sqrt(@max(1, ratio))));
        const far = @sqrt(@max(0, 1 / @max(ratio, 1e-9) - 1)) * @as(f32, if (large == sweep) -1 else 1);
        const middle: Point = .{ far * radii[0] * a[1] / radii[1], -far * radii[1] * a[0] / radii[0] };
        const center = (from + p) / @as(Point, @splat(2)) + Point{ cos * middle[0] - sin * middle[1], sin * middle[0] + cos * middle[1] };
        const first = std.math.atan2((a[1] - middle[1]) / radii[1], (a[0] - middle[0]) / radii[0]);
        var angle = std.math.atan2((-a[1] - middle[1]) / radii[1], (-a[0] - middle[0]) / radii[0]) - first;
        if (sweep and angle < 0) angle += std.math.tau;
        if (!sweep and angle > 0) angle -= std.math.tau;
        const steps = @ceil(@abs(angle) / (std.math.pi / 2.0) - 0.001);
        const each = angle / steps;
        const reach = 4.0 / 3.0 * @tan(each / 4);
        var i: f32 = 0;
        while (i < steps) : (i += 1) {
            const on = first + each * i;
            const to = on + each;
            const ends = [_]Point{
                .{ @cos(on) - reach * @sin(on), @sin(on) + reach * @cos(on) },
                .{ @cos(to) + reach * @sin(to), @sin(to) - reach * @cos(to) },
                .{ @cos(to), @sin(to) },
            };
            var out: [3]Point = undefined;
            for (ends, &out) |unit, *o| {
                const q = unit * radii;
                o.* = center + Point{ cos * q[0] - sin * q[1], sin * q[0] + cos * q[1] };
            }
            try r.curveTo(out[0], out[1], if (i + 1 == steps) p else out[2]);
        }
    }

    fn read(r: *Reader) Error!void {
        var command: u8 = 0;
        while (true) {
            r.skip();
            if (r.at == r.text.len) break;
            if (std.ascii.isAlphabetic(r.text[r.at])) {
                command = r.text[r.at];
                r.at += 1;
            }
            const from: Point = if (std.ascii.isLower(command)) r.pen else .{ 0, 0 };
            const before = r.handle;
            r.handle = null;
            switch (std.ascii.toLower(command)) {
                'm' => {
                    if (r.drawing) try r.path.end(true);
                    r.drawing = false;
                    r.pen = try r.point(from);
                    r.start = r.pen;
                    command = if (command == 'm') 'l' else 'L';
                },
                'l' => try r.lineTo(try r.point(from)),
                'h' => try r.lineTo(.{ from[0] + try r.number(), r.pen[1] }),
                'v' => try r.lineTo(.{ r.pen[0], from[1] + try r.number() }),
                'c' => {
                    const a = try r.point(from);
                    const b = try r.point(from);
                    try r.curveTo(a, b, try r.point(from));
                },
                's' => {
                    const a = if (before) |b| r.pen + r.pen - b else r.pen;
                    const b = try r.point(from);
                    try r.curveTo(a, b, try r.point(from));
                },
                'q' => {
                    const a = try r.point(from);
                    const p = try r.point(from);
                    const third: Point = @splat(2.0 / 3.0);
                    try r.curveTo(r.pen + (a - r.pen) * third, p + (a - p) * third, p);
                },
                'a' => {
                    const radius = try r.point(.{ 0, 0 });
                    const turn = std.math.degreesToRadians(try r.number());
                    const large = try r.flag();
                    const sweep = try r.flag();
                    try r.arcTo(@abs(radius), turn, large, sweep, try r.point(from));
                },
                'z' => {
                    if (r.drawing) try r.path.end(false);
                    r.drawing = false;
                    r.pen = r.start;
                },
                else => return error.BadPath,
            }
        }
        if (r.drawing) try r.path.end(true);
    }
};

/// an SVG path of a view box, in a box of the card
pub fn svg(arena: Allocator, d: []const u8, view: [4]f32, x: f32, y: f32, w: f32, h: f32) Error!Path {
    var path: Path = .{ .arena = arena };
    const scale: Point = .{ w / view[2], h / view[3] };
    var reader: Reader = .{ .path = &path, .text = d, .offset = Point{ view[0], view[1] } - Point{ x, y } / scale, .scale = scale };
    try reader.read();
    return path;
}
