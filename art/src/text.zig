//! texts as glyphs: the font each character is in, where HarfBuzz puts it, where lines break, and its pixels
const std = @import("std");
const c = @import("c");
const css = @import("css.zig");
const float = css.float;
const Allocator = std.mem.Allocator;

// a text's own font, by weight or the code's, then those its missing characters are looked for in
const FILES = [_][:0]const u8{
    "Saira-300.ttf",           "Saira-400.ttf",  "Saira-500.ttf",  "Saira-600.ttf",        "JetBrainsMono.ttf",
    "DejaVuSans-Bold-phi.ttf", "DejaVuSans.ttf", "NotoSansSC.ttf", "NotoSansArmenian.ttf", "NotoSansKR.ttf",
};
const MONO = 4;
const FALLBACKS = 5;
const REGULAR = 6; // the fallbacks from there have no bold, which is made from them
const KEPT = 8 << 20; // bytes of glyphs kept from a card to the next

pub const Glyph = struct {
    face: u8,
    id: u32,
    x: f32 = 0, // off its place, as marks are
    y: f32 = 0,
    advance: f32,
    at: u32, // the byte of the text it comes from
    bold: bool = false,
};
pub const Line = struct { glyphs: []const Glyph, width: f32 };
pub const Bitmap = struct { left: i32, top: i32, width: usize, pixels: []const u8 };

const Face = struct {
    ft: c.FT_Face,
    hb: *c.hb_font_t,
    // parts of the font's size
    em: f32,
    ascent: f32,
    descent: f32,
    strike: [2]f32,
};

// `step` is the quarter of a pixel the glyph starts at
const Key = packed struct(u64) { id: u31, bold: bool, size: u24, face: u6, step: u2 };

fn check(err: c_int) error{FreeType}!void {
    if (err != 0) return error.FreeType;
}

pub const Fonts = struct {
    library: c.FT_Library,
    faces: [FILES.len]Face,
    buffer: *c.hb_buffer_t,
    gpa: Allocator,
    glyphs: std.AutoHashMapUnmanaged(Key, Bitmap) = .empty,
    kept: usize = 0,

    /// `find` gives a font's bytes by its file's name, mapped for as long as the program runs
    pub fn init(gpa: Allocator, context: anytype, find: fn (@TypeOf(context), []const u8) anyerror![]const u8) !Fonts {
        var fonts: Fonts = .{ .library = null, .faces = undefined, .buffer = c.hb_buffer_create().?, .gpa = gpa };
        try check(c.FT_Init_FreeType(&fonts.library));
        for (FILES, &fonts.faces) |name, *face| {
            const data = try find(context, name);
            try check(c.FT_New_Memory_Face(fonts.library, data.ptr, @intCast(data.len), 0, &face.ft));
            const blob = c.hb_blob_create(data.ptr, @intCast(data.len), c.HB_MEMORY_MODE_READONLY, null, null);
            const font = c.hb_font_create(c.hb_face_create(blob, 0)).?;
            const em = float(c.hb_face_get_upem(c.hb_font_get_face(font)));
            var extents: c.hb_font_extents_t = undefined;
            _ = c.hb_font_get_h_extents(font, &extents);
            var strike: [2]c.hb_position_t = undefined;
            c.hb_ot_metrics_get_position_with_fallback(font, c.HB_OT_METRICS_TAG_STRIKEOUT_OFFSET, &strike[0]);
            c.hb_ot_metrics_get_position_with_fallback(font, c.HB_OT_METRICS_TAG_STRIKEOUT_SIZE, &strike[1]);
            face.* = .{
                .ft = face.ft,
                .hb = font,
                .em = em,
                .ascent = float(extents.ascender) / em,
                .descent = -float(extents.descender) / em,
                .strike = .{ float(strike[0]) / em, float(strike[1]) / em },
            };
        }
        return fonts;
    }

    pub fn primary(written: css.Type) u8 {
        return if (written.mono) MONO else @intCast(std.math.clamp(written.weight / 100, 3, 6) - 3);
    }

    fn faceOf(fonts: *const Fonts, char: u21, written: css.Type) ?u8 {
        const first = primary(written);
        var id: c.hb_codepoint_t = 0;
        if (c.hb_font_get_nominal_glyph(fonts.faces[first].hb, char, &id) != 0) return first;
        for (FALLBACKS..FILES.len) |i| {
            if (c.hb_font_get_nominal_glyph(fonts.faces[i].hb, char, &id) != 0) return @intCast(i);
        }
        return null;
    }

    pub fn shape(fonts: *Fonts, arena: Allocator, text: []const u8, written: css.Type) ![]Glyph {
        var out: std.ArrayList(Glyph) = .empty;
        var chars = (std.unicode.Utf8View.init(text) catch return error.BadText).iterator();
        var start: usize = 0;
        var face: ?u8 = null;
        while (true) {
            const at = chars.i;
            const char = chars.nextCodepoint();
            // marks stay with what they follow, and so does what no font has
            const joins = char != null and (char.? == 0x200d or (char.? >= 0x300 and char.? < 0x370) or (char.? >= 0xfe00 and char.? < 0xfe10));
            const wanted = if (char == null) null else if (joins and face != null) face else fonts.faceOf(char.?, written) orelse face orelse primary(written);
            if (char != null and (face == null or wanted == face)) {
                face = wanted;
                continue;
            }
            if (face) |f| try fonts.run(arena, &out, text, start, at, f, written);
            if (char == null) return out.items;
            start = at;
            face = wanted;
        }
    }

    fn run(fonts: *Fonts, arena: Allocator, out: *std.ArrayList(Glyph), text: []const u8, start: usize, end: usize, face: u8, written: css.Type) !void {
        const buffer = fonts.buffer;
        const font = &fonts.faces[face];
        c.hb_buffer_clear_contents(buffer);
        c.hb_buffer_add_utf8(buffer, text.ptr, @intCast(text.len), @intCast(start), @intCast(end - start));
        c.hb_buffer_guess_segment_properties(buffer);
        c.hb_shape(font.hb, buffer, null, 0);
        var count: c_uint = 0;
        const infos = c.hb_buffer_get_glyph_infos(buffer, &count);
        const places = c.hb_buffer_get_glyph_positions(buffer, &count);
        const scale = written.size / font.em;
        for (infos[0..count], places[0..count]) |info, place| try out.append(arena, .{
            .face = face,
            .id = info.codepoint,
            .x = float(place.x_offset) * scale,
            .y = -float(place.y_offset) * scale,
            .advance = float(place.x_advance) * scale + written.spacing,
            .at = info.cluster,
            .bold = written.weight >= 600 and face >= REGULAR,
        });
    }

    /// a line's height and where its baseline is in it, the same whatever fonts its characters are in
    pub fn line(fonts: *const Fonts, written: css.Type) [2]f32 {
        const face = &fonts.faces[primary(written)];
        const up = @round(face.ascent * written.size);
        const own = up + @round(face.descent * written.size);
        const height = if (written.line) |times| times * written.size else own;
        return .{ height, @floor((height - own) / 2) + up };
    }

    /// a glyph's coverage starting `step` quarters of a pixel after a whole one
    pub fn bitmap(fonts: *Fonts, glyph: Glyph, size: f32, step: u2) !Bitmap {
        const units: u24 = @intFromFloat(@round(size * 64));
        const key: Key = .{ .id = @intCast(glyph.id), .bold = glyph.bold, .size = units, .face = @intCast(glyph.face), .step = step };
        if (fonts.glyphs.get(key)) |known| return known;
        if (fonts.kept > KEPT) {
            var all = fonts.glyphs.valueIterator();
            while (all.next()) |old| fonts.gpa.free(old.pixels);
            fonts.glyphs.clearRetainingCapacity();
            fonts.kept = 0;
        }
        const face = fonts.faces[glyph.face].ft;
        try check(c.FT_Set_Char_Size(face, 0, units, 72, 72));
        try check(c.FT_Load_Glyph(face, glyph.id, c.FT_LOAD_NO_HINTING | c.FT_LOAD_NO_BITMAP));
        const slot = face.*.glyph;
        // it grows to the right and up, moved back by half to stay in its place
        const thicker: c_long = if (glyph.bold) units / 24 else 0;
        try check(c.FT_Outline_Embolden(&slot.*.outline, thicker));
        c.FT_Outline_Translate(&slot.*.outline, @as(c_long, step) * 16 - @divTrunc(thicker, 2), -@divTrunc(thicker, 2));
        try check(c.FT_Render_Glyph(slot, c.FT_RENDER_MODE_NORMAL));
        const drawn = slot.*.bitmap;
        const made: Bitmap = .{
            .left = slot.*.bitmap_left,
            .top = -slot.*.bitmap_top,
            .width = drawn.width,
            .pixels = if (drawn.width == 0) &.{} else try fonts.gpa.dupe(u8, drawn.buffer[0 .. drawn.width * drawn.rows]),
        };
        try fonts.glyphs.put(fonts.gpa, key, made);
        fonts.kept += made.pixels.len;
        return made;
    }
};

pub fn widthOf(glyphs: []const Glyph) f32 {
    var width: f32 = 0;
    for (glyphs) |glyph| width += glyph.advance;
    return width;
}

fn charAt(text: []const u8, at: usize) u21 {
    const length = std.unicode.utf8ByteSequenceLength(text[at]) catch return text[at];
    return std.unicode.utf8Decode(text[at..][0..length]) catch text[at];
}

// after a space or a hyphen, and around the characters of languages written without spaces
fn breaks(text: []const u8, glyphs: []const Glyph, i: usize) bool {
    const before = charAt(text, glyphs[i - 1].at);
    const after = charAt(text, glyphs[i].at);
    if (after == ' ') return false;
    if (before == ' ' or before == '-') return true;
    const closes = std.mem.indexOfScalar(u21, &.{ '、', '。', '，', '！', '？', '）', '」', '』', '】', '：' }, after) != null;
    return !closes and (before >= 0x2e80 or after >= 0x2e80);
}

fn trimmed(text: []const u8, glyphs: []const Glyph) []const Glyph {
    var end = glyphs.len;
    while (end > 0 and text[glyphs[end - 1].at] == ' ') end -= 1;
    return glyphs[0..end];
}

/// the widest part no line can break
pub fn longest(text: []const u8, glyphs: []const Glyph) f32 {
    var most: f32 = 0;
    var start: usize = 0;
    for (0..glyphs.len + 1) |i| {
        if (i < glyphs.len and (i == 0 or !breaks(text, glyphs, i))) continue;
        most = @max(most, widthOf(trimmed(text, glyphs[start..i])));
        start = i;
    }
    return most;
}

// as much of it as fits before an ellipsis
fn cut(arena: Allocator, glyphs: []const Glyph, limit: f32, dots: []const Glyph) !Line {
    const room = limit - widthOf(dots) + 0.01;
    var width: f32 = 0;
    var end: usize = 0;
    while (end < glyphs.len and width + glyphs[end].advance <= room) : (end += 1) width += glyphs[end].advance;
    return .{ .glyphs = try std.mem.concat(arena, Glyph, &.{ glyphs[0..end], dots }), .width = width + widthOf(dots) };
}

/// the lines of a text in `limit` pixels, `most` of them at most. `dots` ends one that was cut
pub fn wrap(arena: Allocator, text: []const u8, glyphs: []const Glyph, limit: f32, most: usize, dots: []const Glyph) ![]const Line {
    var lines: std.ArrayList(Line) = .empty;
    const fits = limit + 0.01;
    var start: usize = 0;
    while (start < glyphs.len or lines.items.len == 0) {
        const rest = trimmed(text, glyphs[start..]);
        if (lines.items.len + 1 == most and dots.len > 0 and widthOf(rest) > fits) {
            try lines.append(arena, try cut(arena, rest, limit, dots));
            break;
        }
        var width: f32 = 0;
        var end = glyphs.len;
        var last: ?usize = null;
        for (start..glyphs.len) |i| {
            if (i > start and most > 1 and breaks(text, glyphs, i)) last = i;
            width += glyphs[i].advance;
            if (width > fits and text[glyphs[i].at] != ' ' and last != null) {
                end = last.?;
                break;
            }
        }
        const line = trimmed(text, glyphs[start..end]);
        try lines.append(arena, .{ .glyphs = line, .width = widthOf(line) });
        start = end;
    }
    return lines.items;
}
