#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["UnityPy==1.26.3", "TypeTreeGeneratorAPI"]
# ///
"""Writes prefabs.lua: the objects of the game that Phigros++ copies, for unity.lua to make again.

./prefabs.py ../../../../apks/Phigros-4.2.0
"""
import base64
import io
import sys
import zipfile
from pathlib import Path

import UnityPy
from UnityPy.helpers.TypeTreeGenerator import TypeTreeGenerator

DATA = "assets/bin/Data/"
# the name it's given: where it is, its path and the children it's kept with (all of them when there's none)
WANTED = {
    "popup": ("sharedassets0.assets", "ConfirmationPopup"),
    "songButtons": ("level7", "Canvas", "Translucent Image", "Back", "Play"),
    "songContent": ("level7", "Canvas (1)", "Shadows", "SongCoverPanel", "Background", "upSideMask", "downSideMask", "TopBar",
                    "StartInfos"),
    "songRow": ("sharedassets7.assets", "Song"),
    "settingsTab": ("level6", "Canvas/Settings"),
    "collectionTab": ("level6", "Canvas/Collection"),
    "retry": ("level13", "Canvas/Canvas (1)/Retry"),
    "settingButton": ("sharedassets10.assets", "Button"),
    "settingToggle": ("sharedassets10.assets", "Toggle"),
    "settingSlider": ("sharedassets10.assets", "Slider"),
    "settings": ("level10", "Canvas", "FrameContainer", "TabBar"),
}
DROPPED = {"StartAnimation", "CoverUI", "CIWSDASE", "ATruthSeeker", "SongNameImage", "SongsName百鬼夜行", "SelectForChallengeMode", "SaveDetail",
           "ToggleSimulate", "New", "Buy", "price", "Legacy", "Split", "JudgeLineMask", "PreviewNoteHolder", "AudioSource (0)",
           "AudioSource (1)", "Contacts", "AppInfo", "PlayerCard", "EditBar", "Account", "Gap", "OpenSourceLicense", "Privacy",
           "Tutorial", "AboutUs", "DeleteAccount"}
SPRITE = 96  # the longest side kept of a picture

apk = Path(sys.argv[1])
files = {}
for name in ("base.apk", "split_UnityDataAssetPack.apk"):
    with zipfile.ZipFile(apk / name) as z:
        for entry in sorted((e for e in z.namelist() if e.startswith(DATA)), key=lambda e: int(e.rpartition(".split")[2]) if ".split" in e else 0):
            files.setdefault(entry.removeprefix(DATA).split(".split")[0], []).append((name, entry))
archives = {name: zipfile.ZipFile(apk / name) for name in ("base.apk", "split_UnityDataAssetPack.apk")}


def data(name):
    return b"".join(archives[a].read(e) for a, e in files[name])


env = UnityPy.load(data("globalgamemanagers"))
types = TypeTreeGenerator(next(iter(env.files.values())).unity_version, "AssetStudio")
types.load_il2cpp((apk / "dump/libil2cpp.so").read_bytes(), data("Managed/Metadata/global-metadata.dat"))
loaded = {}
game = UnityPy.Environment()
game.typetree_generator = types


def scene(name):
    if name not in loaded:
        game.load_file(io.BytesIO(data(name)), name=name)
        loaded[name] = game.files[name].objects
    return loaded[name]


classes = {i: o.read_typetree()["m_ClassName"] for i, o in scene("globalgamemanagers.assets").items() if o.type.name == "MonoScript"}


def pointed(o, ref):
    if ref["m_PathID"] == 0:
        return None
    if ref["m_FileID"] == 0:
        return o.assets_file.objects[ref["m_PathID"]]
    return scene(o.assets_file.externals[ref["m_FileID"] - 1].path.rpartition("/")[2]).get(ref["m_PathID"])


def numbers(*values):
    return "{ " + ", ".join(f"{round(x, 3):g}" for v in values for x in (v.values() if isinstance(v, dict) else [v])) + " }"


def quoted(text):
    return '"' + text.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n") + '"'


sprites = {}


def sprite(o, ref):
    found = pointed(o, ref)
    if not found or found.type.name != "Sprite":
        return "false"
    s = found.read(check_read=False)
    if s.m_Name not in sprites:
        texture = pointed(found, found.read_typetree()["m_RD"]["texture"])
        t = texture.read()
        if t.m_StreamData.path:
            path = t.m_StreamData.path.rpartition("/")[2]
            raw = data(path)
            t.image_data = raw[t.m_StreamData.offset : t.m_StreamData.offset + t.m_StreamData.size]
            t.m_StreamData.path = ""
        box = s.m_RD.textureRect
        picture = t.image.crop((int(box.x), int(t.m_Height - box.y - box.height), int(box.x + box.width), int(t.m_Height - box.y)))
        picture.thumbnail((SPRITE, SPRITE))
        out = io.BytesIO()
        picture.save(out, "webp", quality=80)
        sprites[s.m_Name] = "data:image/webp;base64," + base64.b64encode(out.getvalue()).decode()
    return quoted(s.m_Name)


def component(o):
    """a component as a field of its object's table, those unity.lua has no use for left out"""
    if o.type.name == "CanvasGroup":
        return f"CanvasGroup = {o.read_typetree()['m_Alpha']:g}"
    if o.type.name in ("Canvas", "Animator"):
        return f"{o.type.name} = true"
    if o.type.name != "MonoBehaviour":
        return None
    t = o.read_typetree()
    script = t["m_Script"]
    # the trees made from il2cpp miss a padding before this field, its bytes are 3 further
    kind = classes.get(script["m_PathID"] >> 24 if script["m_FileID"] == 1 << 24 else script["m_PathID"])
    off = "" if t["m_Enabled"] else ", off = true"
    if kind in ("Text", "MultiLanguageText"):
        f = t["m_FontData"]
        return (f"text = {{ {quoted(t['m_Text'])}, {numbers(t['m_Color'])}, size = {f['m_FontSize']}, style = {f['m_FontStyle']}, "
                f"align = {f['m_Alignment']}, over = {f['m_HorizontalOverflow']}{', fit = true' if f['m_BestFit'] else ''}{off} }}")
    if kind == "LeanPolygon":
        return f"polygon = {{ {numbers(t['m_Color'])}, {{ {', '.join(numbers(p) for p in t['points'])} }}{off} }}"
    if kind in ("Image", "RawImage"):
        return f"image = {{ {numbers(t['m_Color'])}, {sprite(o, t['m_Sprite']) if kind == 'Image' else 'false'}{off} }}"
    if kind == "Mask":
        return f"Mask = {'true' if o.read_typetree()['m_ShowMaskGraphic'] else '\"hidden\"'}"
    if kind in ("Button", "Slider", "Toggle", "RectMask2D", "ScrollRect"):
        return f"{kind} = true" if t["m_Enabled"] else None
    unknown.add(kind)
    return None


unknown = set()


def written(transform, depth, only=()):
    t = transform.read_typetree()
    go = pointed(transform, t["m_GameObject"])
    g = go.read_typetree()
    pad = "  " * depth
    # a plain Transform holds a canvas, which has the size of the screen
    box = numbers(t["m_AnchorMin"], t["m_AnchorMax"], t["m_Pivot"], t["m_AnchoredPosition"], t["m_SizeDelta"]) if "m_Pivot" in t else "false"
    fields = [quoted(g["m_Name"]), box]
    scale = t["m_LocalScale"]
    if (scale["x"], scale["y"]) not in ((1, 1), (0, 0)):
        fields.append(f"scale = {numbers(scale)}")
    if not g["m_IsActive"]:
        fields.append("hidden = true")
    fields += filter(None, (component(pointed(go, c["component"])) for c in g["m_Component"]))
    lines = [f"{pad}{{ {', '.join(fields)}"]
    children = [pointed(transform, c) for c in t["m_Children"]]
    named = [(pointed(c, c.read_typetree()["m_GameObject"]).read_typetree()["m_Name"], c) for c in children]
    kept = [c for name, c in named if (name in only if only else name not in DROPPED)]
    if not kept:
        return lines[0] + " }"
    return "\n".join([lines[0] + ","] + [written(c, depth + 1) + "," for c in kept] + [pad + "}"])


def find(objects, path):
    first, *rest = path.split("/")
    for o in objects.values():
        if o.type.name not in ("RectTransform", "Transform"):
            continue
        t = o.read_typetree()
        if t["m_Father"]["m_PathID"] == 0 and pointed(o, t["m_GameObject"]).read_typetree()["m_Name"] == first:
            for name in rest:
                t = o.read_typetree()
                o = next(c for c in (pointed(o, c) for c in t["m_Children"])
                         if pointed(c, c.read_typetree()["m_GameObject"]).read_typetree()["m_Name"] == name)
            return o
    raise SystemExit(f"{path} isn't there")


out = []
for name, (file, path, *only) in WANTED.items():
    out.append(f"  {name} =\n{written(find(scene(file), path), 1, only)},")
pictures = "\n".join(f"    [{quoted(n)}] = {quoted(u)}," for n, u in sorted(sprites.items()))
Path(__file__).with_name("prefabs.lua").write_text(
    f"-- made by prefabs.py from Phigros {apk.name.removeprefix('Phigros-')}: an object is its name, its rect (anchors, pivot, position, size), its parts and children\n"
    "return {\n" + "\n".join(out) + "\n  sprites = {\n" + pictures + "\n  },\n}\n")
print("left out:", ", ".join(sorted(map(str, unknown))))
