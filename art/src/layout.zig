//! where each node of a card goes: CSS's rows, columns and absolute boxes, as far as the cards use them
const std = @import("std");
const css = @import("css.zig");
const text = @import("text.zig");
const float = css.float;
const Allocator = std.mem.Allocator;

pub const Icon = struct {
    viewBox: [4]f32,
    paths: []Path,

    pub const Path = struct {
        d: []const u8,
        fill: ?css.Color = null,
        stroke: ?css.Color = null,
        strokeWidth: f32 = 1,
        round: bool = false,
    };
};

/// what the app sends: a box with either a text, an image's file, an icon or other boxes in it
pub const Node = struct {
    style: css.Style = .{},
    text: ?[]const u8 = null,
    image: ?[]const u8 = null,
    icon: ?Icon = null,
    children: []Node = &.{},
    made: Made = .{},

    // everything found here, from its parent's corner
    const Made = struct {
        x: f32 = 0,
        y: f32 = 0,
        w: f32 = 0,
        h: f32 = 0,
        baseline: f32 = 0,
        widest: ?f32 = null,
        narrowest: ?f32 = null,
        written: css.Type = .{},
        glyphs: []text.Glyph = &.{},
        lines: []const text.Line = &.{},
    };
};

const Sides = struct { top: f32, right: f32, bottom: f32, left: f32 };

pub fn insets(s: *const css.Style) Sides {
    return .{
        .top = (s.paddingTop orelse s.padding.y) + if (s.borderTop) |border| border.width else 0,
        .right = s.paddingRight orelse s.padding.x,
        .bottom = (s.paddingBottom orelse s.padding.y) + if (s.borderBottom) |border| border.width else 0,
        .left = (s.paddingLeft orelse s.padding.x) + if (s.borderLeft) |border| border.width else 0,
    };
}

fn isRow(s: *const css.Style) bool {
    return s.display == .flex and s.flexDirection == .row;
}

fn limited(s: *const css.Style, width: f32) f32 {
    return @max(@min(width, s.maxWidth), s.minWidth orelse 0);
}

// its own height, a part of its parent's being nothing when that one isn't told
fn heightIn(s: *const css.Style, told: ?f32) ?f32 {
    const height = s.height orelse return null;
    return if (height.part == 0) height.px else height.of(told orelse return null);
}

// an item of a row or a column, `size` being along it
const Item = struct {
    node: *Node,
    base: f32,
    least: f32,
    most: f32 = std.math.inf(f32),
    size: f32 = 0,
    settled: bool = false,

    // the margin before and after it, and how many of them are auto
    fn margins(item: Item, row: bool) struct { [2]f32, [2]bool } {
        const s = &item.node.style;
        const both = if (row) .{ s.marginLeft, s.marginRight } else .{ s.marginTop, s.marginBottom };
        return .{ .{ both[0].px, both[1].px }, .{ both[0].auto, both[1].auto } };
    }
};

pub const Layout = struct {
    arena: Allocator,
    fonts: *text.Fonts,

    pub fn card(l: Layout, root: *Node, width: f32, height: f32) !void {
        try l.write(root, .{});
        try l.place(root, width, height);
    }

    fn write(l: Layout, n: *Node, around: css.Type) !void {
        n.made.written = around.with(&n.style);
        if (n.text) |said| n.made.glyphs = try l.fonts.shape(l.arena, said, n.made.written);
        for (n.children) |*child| try l.write(child, n.made.written);
    }

    // its width when nothing is cut or wrapped
    fn widest(l: Layout, n: *Node) f32 {
        if (n.made.widest) |known| return known;
        const s = &n.style;
        const fixed = s.width != null and s.width.?.part == 0;
        n.made.widest = limited(s, if (fixed) s.width.?.px else l.inside(n, widest, text.widthOf(n.made.glyphs)));
        return n.made.widest.?;
    }

    // its width when it's cut and wrapped as much as it can be
    fn narrowest(l: Layout, n: *Node) f32 {
        if (n.made.narrowest) |known| return known;
        const s = &n.style;
        const words = if (n.text == null or s.overflow == .hidden) 0 else if (n.made.written.nowrap) text.widthOf(n.made.glyphs) else text.longest(n.text.?, n.made.glyphs);
        var width = l.inside(n, narrowest, words);
        if (s.width) |fixed| {
            if (fixed.part == 0) width = if (n.image != null or n.icon != null) fixed.px else @min(width, fixed.px);
        }
        n.made.narrowest = s.minWidth orelse limited(s, width);
        return n.made.narrowest.?;
    }

    fn inside(l: Layout, n: *Node, measure: fn (Layout, *Node) f32, own: f32) f32 {
        const s = &n.style;
        const row = isRow(s);
        var width = own;
        var count: f32 = 0;
        for (n.children) |*child| {
            if (child.style.position == .absolute) continue;
            const outer = measure(l, child) + child.style.marginLeft.px + child.style.marginRight.px;
            width = if (row) width + outer else @max(width, outer);
            count += 1;
        }
        const around = insets(s);
        if (row) width += s.gap * @max(0, count - 1);
        return width + around.left + around.right;
    }

    /// puts what's in a node of that width, and finds its height when it isn't told
    fn place(l: Layout, n: *Node, width: f32, told: ?f32) anyerror!void {
        const s = &n.style;
        const made = &n.made;
        const around = insets(s);
        const room = @max(0, width - around.left - around.right);
        made.w = width;
        var height: f32 = 0;
        var baseline: ?f32 = null;
        if (n.text) |said| {
            const dots: []const text.Glyph = if (s.textOverflow == .ellipsis or s.lineClamp != null) try l.fonts.shape(l.arena, "…", made.written) else &.{};
            const most = if (made.written.nowrap) 1 else s.lineClamp orelse std.math.maxInt(usize);
            made.lines = try text.wrap(l.arena, said, made.glyphs, room, most, dots);
            const tall, const base = l.fonts.line(made.written);
            height = tall * float(made.lines.len);
            baseline = around.top + base;
        } else if (n.children.len > 0) {
            const inner: ?f32 = if (told) |h| @max(0, h - around.top - around.bottom) else null;
            height = try if (isRow(s)) l.placeRow(n, room, inner, &baseline) else l.placeColumn(n, room, inner, &baseline);
        }
        made.h = told orelse height + around.top + around.bottom;
        made.baseline = baseline orelse made.h;
        for (n.children) |*child| {
            const own = &child.style;
            if (own.position != .absolute) continue;
            const left = own.left orelse 0;
            const across = made.w - left - (own.right orelse 0);
            const wide = if (own.width) |w| w.of(made.w) else if (own.left != null and own.right != null) across else @min(l.widest(child), across);
            const tall = if (own.height) |h| h.of(made.h) else if (own.top != null and own.bottom != null) made.h - own.top.? - own.bottom.? else null;
            try l.place(child, limited(own, wide), tall);
            child.made.x = if (own.left == null and own.right != null) made.w - own.right.? - child.made.w else left;
            child.made.y = if (own.top == null and own.bottom != null) made.h - own.bottom.? - child.made.h else own.top orelse 0;
        }
    }

    fn flow(l: Layout, n: *Node) ![]Item {
        var items: std.ArrayList(Item) = .empty;
        for (n.children) |*child| {
            if (child.style.position != .absolute) try items.append(l.arena, .{ .node = child, .base = 0, .least = 0 });
        }
        return items.items;
    }

    fn placeRow(l: Layout, n: *Node, room: f32, told: ?f32, baseline: *?f32) !f32 {
        const s = &n.style;
        const around = insets(s);
        const items = try l.flow(n);
        for (items) |*item| {
            const own = &item.node.style;
            item.base = if (own.flex > 0) 0 else limited(own, if (own.width) |w| w.of(room) else l.widest(item.node));
            item.least = l.narrowest(item.node);
            item.most = own.maxWidth;
        }
        var y: f32 = 0;
        var start: usize = 0;
        while (start < items.len) {
            var end = start;
            var used: f32 = 0;
            while (end < items.len) : (end += 1) {
                const before, _ = items[end].margins(true);
                const more = items[end].base + before[0] + before[1] + if (end > start) s.gap else 0;
                if (s.flexWrap == .wrap and end > start and used + more > room + 0.01) break;
                used += more;
            }
            const line = items[start..end];
            share(line, room, s.gap, true);
            const alone = s.flexWrap == .nowrap;
            var tall: f32 = 0;
            var above: f32 = 0;
            var below: f32 = 0;
            for (line) |*item| {
                const own = &item.node.style;
                try l.place(item.node, item.size, heightIn(own, told));
                const made = &item.node.made;
                // a cut text only keeps the room it shows in, so a name's number stays beside it
                if (own.textOverflow == .ellipsis and own.flex == 0 and own.width == null and made.lines.len == 1) {
                    item.size = @min(item.size, made.lines[0].width + insets(own).left + insets(own).right);
                }
                const outer = made.h + own.marginTop.px + own.marginBottom.px;
                if ((own.alignSelf orelse s.alignItems) == .baseline) {
                    above = @max(above, own.marginTop.px + made.baseline);
                    below = @max(below, outer - own.marginTop.px - made.baseline);
                } else tall = @max(tall, outer);
            }
            tall = @max(tall, above + below);
            if (alone) tall = told orelse tall;
            var x = around.left;
            spread(line, room, s, true, &x);
            for (line) |item| {
                const own = &item.node.style;
                const made = &item.node.made;
                const how = own.alignSelf orelse s.alignItems;
                const outer = made.h + own.marginTop.px + own.marginBottom.px;
                if (how == .stretch and own.height == null and @abs(tall - outer) > 0.01) try l.place(item.node, item.size, tall - own.marginTop.px - own.marginBottom.px);
                made.y = around.top + y + own.marginTop.px + switch (how) {
                    .center => (tall - outer) / 2,
                    .@"flex-end" => tall - outer,
                    .baseline => above - own.marginTop.px - made.baseline,
                    else => 0,
                };
                if (baseline.* == null) baseline.* = made.y + made.baseline;
            }
            y += tall + s.gap;
            start = end;
        }
        return @max(0, y - s.gap);
    }

    fn placeColumn(l: Layout, n: *Node, room: f32, told: ?f32, baseline: *?f32) !f32 {
        const s = &n.style;
        const around = insets(s);
        const gap = if (s.display == .flex) s.gap else 0;
        const items = try l.flow(n);
        var used = gap * float(items.len -| 1);
        for (items) |*item| {
            const own = &item.node.style;
            const sides, _ = item.margins(false);
            const aside = own.marginLeft.px + own.marginRight.px;
            const how = own.alignSelf orelse s.alignItems;
            const fills = how == .stretch and !own.marginLeft.auto and !own.marginRight.auto and item.node.image == null and item.node.icon == null;
            const wide = if (own.width) |w| w.of(room) else if (fills) room - aside else @min(l.widest(item.node), room - aside);
            try l.place(item.node, limited(own, wide), heightIn(own, told));
            item.least = item.node.made.h;
            item.base = if (own.flex > 0 and told != null) 0 else item.least;
            used += item.base + sides[0] + sides[1];
        }
        if (told) |h| {
            share(items, h, gap, false);
            for (items) |item| {
                if (@abs(item.size - item.node.made.h) > 0.01) try l.place(item.node, item.node.made.w, item.size);
            }
        } else for (items) |*item| {
            item.size = item.base;
        }
        var y = around.top;
        spread(items, told orelse used, s, false, &y);
        for (items) |item| {
            const own = &item.node.style;
            const made = &item.node.made;
            const spare = room - made.w - own.marginLeft.px - own.marginRight.px;
            made.x = around.left + own.marginLeft.px + if (own.marginLeft.auto) spare else switch (own.alignSelf orelse s.alignItems) {
                .center => spare / 2,
                .@"flex-end" => spare,
                else => 0,
            };
            if (baseline.* == null) baseline.* = made.y + made.baseline;
        }
        return used;
    }
};

// gives the items what's left or takes what's missing, again each time one meets its limit
fn share(items: []Item, room: f32, gap: f32, row: bool) void {
    var wanted = gap * float(items.len -| 1);
    for (items) |*item| {
        const sides, _ = item.margins(row);
        item.size = @max(item.base, if (item.node.style.flex > 0) item.least else 0);
        wanted += item.size + sides[0] + sides[1];
    }
    const grows = wanted < room;
    while (true) {
        var free = room - gap * float(items.len -| 1);
        var weights: f32 = 0;
        for (items) |*item| {
            const sides, _ = item.margins(row);
            const weight = if (grows) item.node.style.flex else item.node.style.flexShrink * item.base;
            if (weight == 0) item.settled = true;
            free -= (if (item.settled) item.size else item.base) + sides[0] + sides[1];
            if (!item.settled) weights += weight;
        }
        if (weights == 0) return;
        var met = false;
        for (items) |*item| {
            if (item.settled) continue;
            const weight = if (grows) item.node.style.flex else item.node.style.flexShrink * item.base;
            const size = item.base + free * weight / weights;
            item.size = @max(@min(size, item.most), item.least);
            if (item.size == size) continue;
            item.settled = true;
            met = true;
        }
        if (!met) return;
    }
}

// puts the items one after the other from `at`, with the space left where the style wants it
fn spread(items: []Item, room: f32, s: *const css.Style, row: bool, at: *f32) void {
    const gap = if (s.display == .flex) s.gap else 0;
    var free = room - gap * float(items.len -| 1);
    var autos: f32 = 0;
    for (items) |item| {
        const sides, const auto = item.margins(row);
        free -= item.size + sides[0] + sides[1];
        for (auto) |one| autos += if (one) 1 else 0;
    }
    const extra = if (autos > 0) @max(0, free) / autos else 0;
    var between = gap;
    if (autos == 0) switch (s.justifyContent) {
        .@"flex-start" => {},
        .center => at.* += free / 2,
        .@"flex-end" => at.* += free,
        .@"space-between" => if (items.len > 1) {
            between += @max(0, free) / float(items.len - 1);
        },
    };
    for (items) |item| {
        const sides, const auto = item.margins(row);
        at.* += sides[0] + if (auto[0]) extra else 0;
        if (row) item.node.made.x = at.* else item.node.made.y = at.*;
        at.* += item.size + sides[1] + between + if (auto[1]) extra else 0;
    }
}
