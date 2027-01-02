const std = @import("std");

const FREETYPE = [_][]const u8{
    "base/ftbase.c", "base/ftbitmap.c", "base/ftdebug.c",      "base/ftglyph.c", "base/ftinit.c",
    "base/ftmm.c",   "base/ftstroke.c", "base/ftsystem.c",     "gzip/ftgzip.c",  "psnames/psnames.c",
    "sfnt/sfnt.c",   "smooth/smooth.c", "truetype/truetype.c",
};
const LIBDEFLATE = [_][]const u8{
    "lib/adler32.c",       "lib/crc32.c",            "lib/deflate_compress.c", "lib/utils.c",
    "lib/zlib_compress.c", "lib/x86/cpu_features.c",
};

pub fn build(b: *std.Build) void {
    // one static file, for the processor of illustrious and newer
    const target = b.resolveTargetQuery(.{
        .cpu_arch = .x86_64,
        .cpu_model = .{ .explicit = &std.Target.x86.cpu.x86_64_v3 },
        .os_tag = .linux,
        .abi = .musl,
    });
    const freetype = b.dependency("freetype", .{});
    const harfbuzz = b.dependency("harfbuzz", .{});
    const libdeflate = b.dependency("libdeflate", .{});

    const c = b.addTranslateC(.{ .root_source_file = b.path("src/c.h"), .target = target, .optimize = .fast });
    const art = b.createModule(.{
        .root_source_file = b.path("src/main.zig"),
        .target = target,
        .optimize = .safe,
        .link_libc = true,
        .link_libcpp = true,
        .strip = true,
        .sanitize_c = .off,
    });
    for ([_]std.Build.LazyPath{ freetype.path("include"), harfbuzz.path("src"), libdeflate.path(""), b.path("src") }) |path| {
        c.addIncludePath(path);
        art.addIncludePath(path);
    }
    art.addImport("c", c.createModule());
    art.addCSourceFiles(.{
        .root = freetype.path("src"),
        .files = &FREETYPE,
        .flags = &.{ "-O2", "-DFT2_BUILD_LIBRARY", "-DFT_CONFIG_MODULES_H=<modules.h>" },
    });
    art.addCSourceFiles(.{
        .root = harfbuzz.path("src"),
        .files = &.{"harfbuzz.cc"},
        .flags = &.{ "-O2", "-fno-exceptions", "-fno-rtti", "-fno-threadsafe-statics", "-DHB_NO_MT" },
    });
    art.addCSourceFiles(.{ .root = libdeflate.path(""), .files = &LIBDEFLATE, .flags = &.{"-O2"} });
    b.installArtifact(b.addExecutable(.{ .name = "art", .root_module = art }));
}
