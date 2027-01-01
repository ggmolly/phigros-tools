-- the little of Unity that the Lua of phigrospp.ui draws with, its objects written as svg. what isn't here fails by its
-- name, so a component that needs more says what to add. game.lua has what's the game's

WIDTH, HEIGHT = 1920, 1080 -- of the screen
local ASCENT, DESCENT = 1.135, 0.439 -- Saira's, in its size
local clock, dirty = 0, true

function now() return clock end

-- a table that fails when it's asked for what it lacks
function strict(name, fields)
  return setmetatable(fields, { __index = function(_, key) error(("unity.lua has no %s.%s"):format(name, key), 2) end })
end

local AXES = { x = 1, y = 2, z = 3, w = 4, r = 1, g = 2, b = 3, a = 4 }
local Vector = { __index = function(v, key) return AXES[key] and rawget(v, AXES[key]) end }
local function vector(...) return setmetatable({ ... }, Vector) end

-- a C# array, which starts at 0, and a C# list
function array(items)
  local made = setmetatable({}, { __len = function() return #items end })
  for i, item in ipairs(items) do made[i - 1] = item end
  return made
end
local List = { __index = {
  Add = function(list, item) list[#list + 1] = vector(table.unpack(item)) end,
  Clear = function(list) for key in pairs(list) do list[key] = nil end end,
  get_Item = function(list, i) return list[i + 1] end,
  set_Item = function(list, i, item) list[i + 1] = vector(table.unpack(item)) end,
} }

-- a class of objects: fields are their defaults (NONE for nil), get and set what's computed, methods their functions.
-- a list given to a field that holds a vector becomes one
NONE = {}
function class(name, is)
  local c = { name = name, parent = is.parent }
  for _, part in ipairs({ "fields", "get", "set", "methods" }) do
    c[part] = setmetatable(is[part] or {}, { __index = is.parent and is.parent[part] })
  end
  c.meta = {
    class = c,
    __index = function(o, key)
      local value = rawget(o, "own")[key]
      if value ~= nil then return value end
      if c.get[key] then return c.get[key](o) end
      if c.methods[key] then return c.methods[key] end
      value = c.fields[key]
      if value == nil then error(("unity.lua: a %s has no %s"):format(name, tostring(key)), 2) end
      if value ~= NONE then return value end
    end,
    __newindex = function(o, key, value)
      dirty = true
      if c.set[key] then return c.set[key](o, value) end
      if c.fields[key] == nil then error(("unity.lua: a %s has no %s to set"):format(name, tostring(key)), 2) end
      if type(value) == "table" and getmetatable(c.fields[key]) == Vector then value = vector(table.unpack(value, 1, 4)) end
      rawget(o, "own")[key] = value
    end,
  }
  return setmetatable(c, {
    __call = function(_, ...)
      local o = setmetatable({ own = {} }, c.meta)
      if c.methods.new then c.methods.new(o, ...) end
      return o
    end,
    __index = function(_, key) error(("unity.lua: %s has no %s"):format(name, key), 2) end,
  })
end

function own(o) return rawget(o, "own") end
local function kind(o) return getmetatable(o).class end

-- whether an object is of a class or of one made from it
local function is(o, wanted)
  local c = kind(o)
  while c do
    if c == wanted then return true end
    c = rawget(c, "parent")
  end
  return false
end

local Component = class("Component", { fields = { enabled = true }, get = {
  transform = function(c) return c.gameObject.transform end,
  name = function(c) return c.gameObject.name end,
}, set = {
  name = function(c, name) c.gameObject.name = name end,
}, methods = {
  GetComponent = function(c, wanted) return c.gameObject:GetComponent(wanted) end,
  GetComponentInChildren = function(c, wanted) return c.gameObject:GetComponentInChildren(wanted) end,
  GetComponentsInChildren = function(c, wanted) return c.gameObject:GetComponentsInChildren(wanted) end,
  GetComponentInParent = function(c, wanted)
    local t = c.transform
    while t do
      local found = t.gameObject:GetComponent(wanted)
      if found then return found end
      t = t.parent
    end
  end,
} })

local case -- the transform a case draws in
-- where a transform is in its parent, from its bottom left: its size and its pivot's place. a canvas fills the screen
local function layout(t)
  local parent, size, low, high, pivot, at = t.parent, t.sizeDelta, t.anchorMin, t.anchorMax, t.pivot, t.anchoredPosition
  if not parent then
    if t == case then return size.x, size.y, at.x, at.y end
    return WIDTH, HEIGHT, pivot.x * WIDTH, pivot.y * HEIGHT
  end
  local pw, ph = layout(parent)
  local w, h = (high.x - low.x) * pw + size.x, (high.y - low.y) * ph + size.y
  return w, h, pw * (low.x + (high.x - low.x) * pivot.x) + at.x, ph * (low.y + (high.y - low.y) * pivot.y) + at.y
end

-- its pivot on the screen and its scale, turns left aside: nothing that takes a finger is turned
local function world(t)
  local _, _, x, y = layout(t)
  if not t.parent then return x, y, t.localScale.x end
  local pw, ph = layout(t.parent)
  local px, py, scale = world(t.parent)
  local pivot = t.parent.pivot
  return px + (x - pivot.x * pw) * scale, py + (y - pivot.y * ph) * scale, scale * t.localScale.x
end

local function siblings(t) return own(t.parent).children end
local function indexOf(list, item) for i, each in ipairs(list) do if each == item then return i end end end
local function axis(v, key) return v[key] or v[AXES[key]] end

-- moves the edges of a shape, given from its anchors
local function stretch(t, low, high)
  low, high = vector(table.unpack(low)), vector(table.unpack(high))
  local w, h = high.x - low.x, high.y - low.y
  t.sizeDelta, t.anchoredPosition = { w, h }, { low.x + w * t.pivot.x, low.y + h * t.pivot.y }
end

local RectTransform = class("RectTransform", { parent = Component, fields = {
  anchorMin = vector(0.5, 0.5), anchorMax = vector(0.5, 0.5), pivot = vector(0.5, 0.5), anchoredPosition = vector(0, 0),
  sizeDelta = vector(100, 100), localScale = vector(1, 1, 1), localEulerAngles = vector(0, 0, 0), parent = NONE,
  rotation = vector(0, 0, 0, 1), hasChanged = true,
}, get = {
  childCount = function(t) return #own(t).children end,
  rect = function(t)
    local w, h = layout(t)
    return { m_XMin = -t.pivot.x * w, m_YMin = -t.pivot.y * h, m_Width = w, m_Height = h }
  end,
  position = function(t)
    local x, y = world(t)
    return vector(x, y, 0)
  end,
  lossyScale = function(t)
    local _, _, scale = world(t)
    return vector(scale, scale, 1)
  end,
  offsetMin = function(t)
    return vector(t.anchoredPosition.x - t.pivot.x * t.sizeDelta.x, t.anchoredPosition.y - t.pivot.y * t.sizeDelta.y)
  end,
  offsetMax = function(t) return vector(t.offsetMin.x + t.sizeDelta.x, t.offsetMin.y + t.sizeDelta.y) end,
}, set = {
  offsetMin = function(t, to) stretch(t, to, t.offsetMax) end,
  offsetMax = function(t, to) stretch(t, t.offsetMin, to) end,
  position = function(t, to) if t.parent then t.localPosition = t.parent:InverseTransformPoint(to) end end,
  localPosition = function(t, to)
    local pw, ph = layout(t.parent)
    local low, high, pivot, middle = t.anchorMin, t.anchorMax, t.pivot, t.parent.pivot
    t.anchoredPosition = { axis(to, "x") + pw * (middle.x - low.x - (high.x - low.x) * pivot.x),
      axis(to, "y") + ph * (middle.y - low.y - (high.y - low.y) * pivot.y) }
  end,
}, methods = {
  new = function(t) own(t).children = {} end,
  GetChild = function(t, i) return own(t).children[i + 1] end,
  SetParent = function(t, parent, stays)
    local x, y = world(t)
    if t.parent then table.remove(siblings(t), indexOf(siblings(t), t)) end
    t.parent = parent
    if not parent then return end
    table.insert(own(parent).children, t)
    if stays ~= false then t.position = { x, y } end
  end,
  GetSiblingIndex = function(t) return indexOf(siblings(t), t) - 1 end,
  SetSiblingIndex = function(t, i)
    table.remove(siblings(t), indexOf(siblings(t), t))
    table.insert(siblings(t), math.min(i, #siblings(t)) + 1, t)
    dirty = true
  end,
  SetAsFirstSibling = function(t) t:SetSiblingIndex(0) end,
  SetAsLastSibling = function(t) t:SetSiblingIndex(#siblings(t)) end,
  Find = function(t, path)
    for name in path:gmatch("[^/]+") do
      local found
      for _, child in ipairs(own(t).children) do found = found or child.gameObject.name == name and child end
      if not found then return end
      t = found
    end
    return t
  end,
  IsChildOf = function(t, other)
    while t and t ~= other do t = t.parent end
    return t ~= nil
  end,
  TransformPoint = function(t, point)
    local x, y, scale = world(t)
    return vector(x + axis(point, "x") * scale, y + axis(point, "y") * scale, 0)
  end,
  InverseTransformPoint = function(t, point)
    local x, y, scale = world(t)
    return vector((axis(point, "x") - x) / scale, (axis(point, "y") - y) / scale, 0)
  end,
} })
local tops = {} -- the objects without a parent, drawn in the order of their canvases

local GameObject = class("GameObject", { fields = { name = "", activeSelf = true, layer = 0 }, get = {
  gameObject = function(go) return go end,
  activeInHierarchy = function(go)
    return go.activeSelf and (not go.transform.parent or go.transform.parent.gameObject.activeInHierarchy)
  end,
}, methods = {
  new = function(go, name)
    go.name, own(go).components = name, {}
    own(go).transform = go:AddComponent(RectTransform)
    tops[#tops + 1] = go
  end,
  SetActive = function(go, active) go.activeSelf = active end,
  AddComponent = function(go, wanted)
    if wanted == RectTransform and own(go).transform then return go.transform end
    local component = wanted()
    own(component).gameObject = go
    table.insert(own(go).components, component)
    dirty = true
    return component
  end,
  GetComponent = function(go, wanted)
    for _, component in ipairs(own(go).components) do if is(component, wanted) then return component end end
  end,
  GetComponentInChildren = function(go, wanted) return go:GetComponentsInChildren(wanted)[0] end,
  GetComponentsInChildren = function(go, wanted)
    local found = {}
    local function look(each)
      found[#found + 1] = each:GetComponent(wanted)
      for _, child in ipairs(own(each.transform).children) do look(child.gameObject) end
    end
    look(go)
    return array(found)
  end,
} })

-- takes an object out of what's drawn: one only there to be copied
function asset(go) table.remove(tops, indexOf(tops, go)) end

-- a copy of an object with what it holds, where what pointed in the original points in the copy
local function instantiate(original, parent, stays)
  local copies = {}
  local function copy(go)
    local twin = setmetatable({ own = {} }, GameObject.meta)
    copies[go] = twin
    for key, value in pairs(own(go)) do own(twin)[key] = value end
    own(twin).components = {}
    for i, component in ipairs(own(go).components) do
      local other = setmetatable({ own = {} }, kind(component).meta)
      copies[component], own(twin).components[i] = other, other
      for key, value in pairs(own(component)) do own(other)[key] = value end
      own(other).gameObject = twin
    end
    local t, children = copies[go.transform], {}
    own(twin).transform = t
    for i, child in ipairs(own(go.transform).children) do
      children[i] = copy(child.gameObject).transform
      own(children[i]).parent = t
    end
    own(t).children = children
    return twin
  end
  local function moved(value)
    if type(value) ~= "table" or getmetatable(value) == Vector then return value end
    if rawget(value, "own") then return copies[value] or value end
    local made = {}
    for key, each in pairs(value) do made[key] = moved(each) end
    return setmetatable(made, getmetatable(value))
  end
  local twin = copy(original.gameObject)
  for _, each in pairs(copies) do
    for key, value in pairs(own(each)) do own(each)[key] = moved(value) end
  end
  own(twin.transform).parent, tops[#tops + 1] = nil, twin
  if parent then twin.transform:SetParent(parent, stays or false) end
  dirty = true
  return copies[original] or twin
end

-- the pixels of a texture, from its bottom left, as the bmp the svg shows
local ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
local function base64(bytes)
  local out = {}
  for i = 1, #bytes, 3 do
    local a, b, c = bytes:byte(i, i + 2)
    local n = a << 16 | (b or 0) << 8 | (c or 0)
    for shift = 18, 0, -6 do
      local digit = (n >> shift & 63) + 1
      out[#out + 1] = (shift == 6 and not b or shift == 0 and not c) and "=" or ALPHABET:sub(digit, digit)
    end
  end
  return table.concat(out)
end
local function bmp(width, height, pixels)
  return "data:image/bmp;base64," .. base64(string.pack("<c2I4I4I4I4i4i4I2I2I4I4i4i4I4I4I4I4I4I4c4", "BM", 122 + #pixels, 0, 122,
    108, width, height, 1, 32, 3, #pixels, 0, 0, 0, 0, 0xFF, 0xFF00, 0xFF0000, 0xFF000000, "BGRs") .. ("\0"):rep(48) .. pixels)
end

Texture = class("Texture2D", { fields = { width = 0, height = 0, wrapMode = 0, filterMode = 1, hideFlags = 0 }, get = {
  url = function(t)
    own(t).drawn = own(t).drawn or bmp(t.width, t.height, own(t).pixels)
    return own(t).drawn
  end,
}, methods = {
  new = function(t, width, height) t.width, t.height = width, height end,
  SetPixels32 = function(t, pixels)
    local bytes = {}
    for i, p in ipairs(pixels) do bytes[i] = string.char(p.r, p.g, p.b, p.a) end
    own(t).pixels = table.concat(bytes)
  end,
  LoadRawTextureData = function(t, pixels) own(t).pixels = pixels end,
  Apply = function() end,
} })
local Sprite = class("Sprite", { fields = { texture = NONE, hideFlags = 0 } })

-- a picture of the site or of prefabs.lua by its url
function pictured(url)
  local texture = Texture(extent(url, "width"), extent(url, "height"))
  own(texture).drawn = url
  return texture
end
function sprited(texture)
  local sprite = Sprite()
  sprite.texture = texture
  return sprite
end

local WHITE = vector(1, 1, 1, 1)
local Graphic = class("Graphic", { parent = Component, fields = { color = WHITE, raycastTarget = true }, get = {
  rectTransform = function(g) return g.transform end,
}, methods = { SetVerticesDirty = function() dirty = true end } })
local Image = class("Image", { parent = Graphic, fields = { sprite = NONE, type = 0 } })
local RawImage = class("RawImage", { parent = Graphic, fields = { texture = NONE, uvRect = vector(0, 0, 1, 1) } })
local Polygon = class("LeanPolygon", { parent = Graphic, fields = { Blur = 0 },
  methods = { new = function(p) own(p).Points = setmetatable({}, List) end } })

-- the runs of a line that look alike: { text, bold =, italic =, colour =, size = }. open is the tags still open, which go on in
-- the next line
local TAGS = { b = true, i = true, color = true, size = true }
local function runsOf(text, line, open)
  local bold = text.fontStyle % 2 == 1
  if not text.supportRichText then return { { line, bold = bold } } end
  local runs, from = {}, 1
  local function add(to)
    if to >= from then
      runs[#runs + 1] = { line:sub(from, to), bold = bold or open.b, italic = open.i, colour = open.color, size = open.size }
    end
  end
  for at, slash, tag, value, past in line:gmatch("()<(/?)(%a+)=?([^>]*)>()") do
    if TAGS[tag] then
      add(at - 1)
      from, open[tag] = past, slash == "" and (value ~= "" and value or true) or nil
    end
  end
  add(#line)
  return runs
end
local function wide(text, line, open)
  local tags, width = {}, 0
  for tag, value in pairs(open) do tags[tag] = value end
  for _, run in ipairs(runsOf(text, line, tags)) do width = width + measure(run[1], tonumber(run.size) or text.fontSize, run.bold or false) end
  return width
end

-- the lines of a text as their runs: cut at its line ends and, when it wraps, at the words that don't fit its box
local function linesOf(text, box)
  local lines, open = {}, {}
  local function add(line) lines[#lines + 1] = { runs = runsOf(text, line:gsub("%s+$", ""), open) } end
  for line in (text.text .. "\n"):gmatch("(.-)\n") do
    local current
    for word in line:gmatch("%s*%S+") do
      if box and current and wide(text, current .. word, open) > box then
        add(current)
        current = word:gsub("^%s+", "")
      else
        current = (current or "") .. word
      end
    end
    add(current or "")
  end
  return lines
end
local function boxOf(text) return text.horizontalOverflow == 0 and layout(text.transform) or nil end
local LINE = ASCENT + DESCENT
local Text = class("Text", { parent = Graphic, fields = {
  text = "", font = NONE, fontSize = 14, fontStyle = 0, alignment = 0, horizontalOverflow = 0, verticalOverflow = 0,
  supportRichText = true, lineSpacing = 1, resizeTextForBestFit = false, pixelsPerUnit = 1,
  cachedTextGenerator = { lines = { Count = 0 } }, -- a document's links are drawn, not tapped
}, get = {
  preferredWidth = function(text)
    local most = 0
    for line in (text.text .. "\n"):gmatch("(.-)\n") do most = math.max(most, wide(text, line, {})) end
    return most
  end,
  preferredHeight = function(text) return #linesOf(text, boxOf(text)) * text.fontSize * LINE * text.lineSpacing end,
} })

local function event() return { m_PersistentCalls = { m_Calls = setmetatable({}, List) }, m_CallsDirty = false } end
local Selectable = class("Selectable", { parent = Component, fields = { interactable = true },
  methods = { IsInteractable = function(s) return s.interactable end } })
local Button = class("Button", { parent = Selectable, fields = { onClick = NONE },
  methods = { new = function(b) own(b).onClick = event() end } })
local Toggle = class("Toggle", { parent = Selectable, fields = { m_IsOn = false } })
local Group = class("CanvasGroup", { parent = Component,
  fields = { alpha = 1, blocksRaycasts = true, interactable = true, ignoreParentGroups = false } })
local Mask = class("Mask", { parent = Component, fields = { showMaskGraphic = true } })
local RectMask = class("RectMask2D", { parent = Component })
local Canvas = class("Canvas", { parent = Component, fields = { renderMode = 0, sortingOrder = 0, sortingLayerID = 0,
  overrideSorting = false, worldCamera = NONE, planeDistance = 0 } })
local Scaler = class("CanvasScaler", { parent = Component, fields = { uiScaleMode = 0, referenceResolution = vector(0, 0),
  matchWidthOrHeight = 0, screenMatchMode = 0 } })
local Raycaster = class("GraphicRaycaster", { parent = Component })

-- a point of the screen in a shape, from its bottom left, and whether it's in it
local function within(t, x, y)
  local w, h = layout(t)
  local px, py, scale = world(t)
  x, y = (x - px) / scale + t.pivot.x * w, (y - py) / scale + t.pivot.y * h
  return x, y, x >= 0 and y >= 0 and x <= w and y <= h, w, h
end

-- what a finger drags: a slider's handle, and a list
local Slider = class("Slider", { parent = Selectable, fields = { minValue = 0, maxValue = 1, wholeNumbers = false,
  onValueChanged = NONE }, get = {
  value = function(s) return own(s).at or s.minValue end,
  m_Value = function(s) return s.value end,
}, set = {
  value = function(s, value)
    value = math.max(s.minValue, math.min(s.maxValue, value))
    own(s).at = s.wholeNumbers and math.floor(value + 0.5) or value
    local far, handle = (own(s).at - s.minValue) / (s.maxValue - s.minValue), s.transform:Find("Handle Slide Area/Handle")
    handle.anchorMin, handle.anchorMax = { far, 0 }, { far, 1 }
  end,
}, methods = {
  new = function(s) own(s).onValueChanged = event() end,
  Drag = function(s, x, y)
    local at, _, _, w = within(s.transform:Find("Handle Slide Area"), x, y)
    s.value = s.minValue + at / w * (s.maxValue - s.minValue)
  end,
} })
local Scroll = class("ScrollRect", { parent = Component, fields = { viewport = NONE, content = NONE, horizontal = true,
  vertical = true, movementType = 1, m_Dragging = false }, methods = {
  StopMovement = function() end,
  Drag = function(s, x, y, fromX, fromY)
    local w, h = layout(s.viewport)
    local wide, high = layout(s.content)
    local at = s.content.anchoredPosition
    s.content.anchoredPosition = {
      s.horizontal and math.max(math.min(0, w - wide), math.min(0, at.x + x - fromX)) or at.x,
      s.vertical and math.max(0, math.min(math.max(0, high - h), at.y + y - fromY)) or at.y }
  end,
} })

-- what's typed comes from the browser's own prompt, at once
local Field = class("InputField", { parent = Selectable, fields = { textComponent = NONE, lineType = 0, characterLimit = 0,
  isFocused = false, wasCanceled = false, caretColor = WHITE, customCaretColor = false }, get = {
  text = function(f) return own(f).typed or "" end,
  placeholder = function(f) return own(f).hint end,
}, set = {
  text = function(f, text)
    own(f).typed, f.textComponent.text = text, text
    f.placeholder.enabled = text == ""
  end,
  placeholder = function(f, hint) own(f).hint = hint end,
} })

local function destroy(o)
  dirty = true
  if kind(o) ~= GameObject then
    own(o).dead = true
    if not own(o).gameObject then return end
    local components = own(o.gameObject).components
    return table.remove(components, indexOf(components, o))
  end
  local children = own(o.transform).children
  for i = #children, 1, -1 do destroy(children[i].gameObject) end
  for _, component in ipairs(own(o).components) do own(component).dead = true end
  if o.transform.parent then table.remove(siblings(o.transform), indexOf(siblings(o.transform), o.transform)) end
  own(o).dead = true
end

local doomed = {} -- what Destroy was given, gone once the frame is over
local finger, objects, scene = nil, {}, { handle = 0, name = "Loading" }
-- what the scene has one of, by its class, and the scene itself
function put(of, object) objects[of] = object end
function enter(name) scene = { handle = scene.handle + 1, name = name } end

CS = strict("CS", {
  Lean = { Gui = strict("Lean.Gui", { LeanPolygon = Polygon }) },
  UnityEngine = strict("UnityEngine", {
    GameObject = GameObject, RectTransform = RectTransform, Texture2D = Texture, CanvasGroup = Group, Canvas = Canvas,
    Component = Component, Font = "font",
    Object = strict("Object", { Destroy = function(o) doomed[#doomed + 1] = o end, DestroyImmediate = destroy, Instantiate = instantiate,
      DontDestroyOnLoad = function() end, FindObjectOfType = function(wanted) return objects[wanted] end }),
    Resources = { FindObjectsOfTypeAll = function(wanted) return array({ objects[wanted] }) end },
    Sprite = { Create = sprited },
    ImageConversion = { LoadImage = function(texture, url)
      local picture = pictured(url)
      own(texture).drawn, texture.width, texture.height = url, picture.width, picture.height
    end },
    Screen = { width = WIDTH, height = HEIGHT },
    Time = setmetatable({}, { __index = function(_, key) return key == "frameCount" and phigrospp.frame or 1 / 60 end }),
    Input = setmetatable({ GetKeyDown = function() return false end, GetTouch = function() return finger end }, {
      __index = function(_, key)
        if key == "touchCount" then return finger and 1 or 0 end
        return array({ finger })
      end }),
    TouchScreenKeyboard = { Open = function(text, _, _, _, _, _, hint)
      local typed = prompt(hint, text)
      return { status = typed and 1 or 2, text = typed }
    end },
    UI = strict("UI", { Image = Image, RawImage = RawImage, Text = Text, MultiLanguageText = Text, Button = Button,
      Toggle = Toggle, Slider = Slider, InputField = Field, Mask = Mask, RectMask2D = RectMask, ScrollRect = Scroll,
      CanvasScaler = Scaler, GraphicRaycaster = Raycaster }),
    EventSystems = { EventSystem = { current = {} } },
    SceneManagement = {
      SceneManager = { GetActiveScene = function() return { m_Handle = scene.handle } end },
      Scene = { GetPathInternal = function() return ("/%s.unity"):format(scene.name) end },
    },
  }),
})
rawset(Button, "ButtonClickedEvent", event)

il2cpp = strict("il2cpp", {
  typeof = function(wanted) return wanted end,
  bytes = function(bytes) return bytes end,
  unbytes = function(bytes) return bytes end,
  is = is,
  alive = function(o) return o ~= nil and o ~= false and not own(o).dead end,
})

-- the svg, from its top left where Unity counts from the bottom left
local out, tapped, grips, later, filters, clips, prefix
local function add(form, ...) out[#out + 1] = form:format(...) end
local function escaped(text) return (text:gsub("&", "&amp;"):gsub("<", "&lt;"):gsub(">", "&gt;")) end
local function paint(c) return ('fill="rgb(%g %g %g)" fill-opacity="%g"'):format(c.r * 255, c.g * 255, c.b * 255, c.a) end

-- a texture over a box, in a color. its tint is a filter, which a white one does without
local function picture(url, c, w, h, pixelated)
  local look = ('opacity="%g"'):format(c.a)
  if c.r ~= 1 or c.g ~= 1 or c.b ~= 1 then
    local key = ("%g %g %g %g"):format(c.r, c.g, c.b, c.a)
    if not filters[key] then
      filters[key] = ("%s-tint-%d"):format(prefix, #out)
      add('<filter id="%s" color-interpolation-filters="sRGB"><feColorMatrix values="%g 0 0 0 0 0 %g 0 0 0 0 0 %g 0 0 0 0 0 %g 0"/></filter>',
        filters[key], c.r, c.g, c.b, c.a)
    end
    look = ('filter="url(#%s)"'):format(filters[key])
  end
  add('<image href="%s" width="%g" height="%g" preserveAspectRatio="none" %s%s/>', escaped(url), w, h, look,
    pixelated and ' image-rendering="pixelated"' or "")
end

-- a RawImage showing a part of its texture (uvRect), backwards when a side of it is negative and repeated past the
-- texture's own. a side of 0 takes a single column or row of its pixels
local function part(c, w, h)
  local texture, uv = c.texture, c.uvRect
  local u, v, wide, high, url = uv.x, uv.y, uv.z, uv.w, texture.url
  if wide == 0 or high == 0 then
    local columns, rows, kept = texture.width, texture.height, {}
    local first, last = wide == 0 and u * columns // 1 or 0, wide == 0 and u * columns // 1 or columns - 1
    for row = high == 0 and v * rows // 1 or 0, high == 0 and v * rows // 1 or rows - 1 do
      kept[#kept + 1] = own(texture).pixels:sub(((row * columns + first) * 4 + 1) // 1, ((row * columns + last + 1) * 4) // 1)
    end
    url = bmp((last - first + 1) // 1, #kept, table.concat(kept))
    if wide == 0 then u, wide = 0, 1 end
    if high == 0 then v, high = 0, 1 end
  end
  local iw, ih, pixelated = w / math.abs(wide), h / math.abs(high), texture.filterMode == 0 and own(texture).pixels
  if math.abs(wide) > 1 or math.abs(high) > 1 then
    clips = clips + 1
    add('<pattern id="%s-clip-%d" width="%g" height="%g" patternUnits="userSpaceOnUse">', prefix, clips, iw, ih)
    picture(url, c.color, iw, ih, pixelated)
    return add('</pattern><rect width="%g" height="%g" fill="url(#%s-clip-%d)"/>', w, h, prefix, clips)
  end
  add('<svg width="%g" height="%g"><g transform="translate(%g %g) scale(%d %d)">', w, h, -u / wide * w,
    h - (1 - v) / high * h, wide < 0 and -1 or 1, high < 0 and -1 or 1)
  picture(url, c.color, iw, ih, pixelated)
  add("</g></svg>")
end

local function outline(polygon, w, h)
  local points = {}
  for i, p in ipairs(polygon.Points) do points[i] = ("%g,%g"):format(p[3] * w + p[1], (1 - p[4]) * h - p[2]) end
  return ('<polygon points="%s"'):format(table.concat(points, " "))
end

local ENDS = { [0] = "start", "middle", "end" }
local function write(text, w, h)
  local size, lines = text.fontSize, linesOf(text, not text.resizeTextForBestFit and boxOf(text) or nil)
  if text.resizeTextForBestFit then size = size * math.min(1, w / math.max(1, text.preferredWidth)) end
  local step, column, row = size * LINE * text.lineSpacing, text.alignment % 3, text.alignment // 3
  local y = (h - #lines * step) * row / 2 + size * ASCENT
  for i, line in ipairs(lines) do
    local spans = {}
    for j, run in ipairs(line.runs) do
      local look = (run.bold and ' font-weight="700"' or "") .. (run.italic and ' font-style="italic"' or "")
        .. (run.colour and (' fill="%s"'):format(run.colour) or "") .. (run.size and (' font-size="%s"'):format(run.size) or "")
      spans[j] = look == "" and escaped(run[1]) or ("<tspan%s>%s</tspan>"):format(look, escaped(run[1]))
    end
    if spans[1] then
      add('<text x="%g" y="%g" font-size="%g" text-anchor="%s" xml:space="preserve" %s>%s</text>', w * column / 2,
        y + (i - 1) * step, size, ENDS[column], paint(text.color), table.concat(spans))
    end
  end
end

local GRAPHICS = { [Polygon] = true, [Image] = true, [RawImage] = true, [Text] = true }
local TAPPED, DRAGGED = { Button, Toggle, Field }, { Slider, Scroll }

-- a transform and what it holds. a canvas with an order of its own is drawn after everything, out of any mask
local function draw(t, over)
  local go = t.gameObject
  if not go.activeSelf then return end
  local canvas = t.parent and go:GetComponent(Canvas)
  if canvas and canvas.overrideSorting and not over then
    later[#later + 1] = t
    return
  end
  local w, h, x, y = layout(t)
  local above, pivot, scale, angle = HEIGHT, t.pivot, t.localScale, t.localEulerAngles.z
  if over then
    local sx, sy, size = world(t)
    x, y, scale = sx, sy, vector(size, size)
  elseif t.parent then
    above = select(2, layout(t.parent))
  end
  local group, tap = go:GetComponent(Group), nil
  for _, wanted in ipairs(TAPPED) do tap = tap or go:GetComponent(wanted) end
  for _, wanted in ipairs(DRAGGED) do grips[#grips + 1] = go:GetComponent(wanted) end
  add('<g transform="translate(%g %g)', x, above - y)
  if angle ~= 0 then add(" rotate(%g)", -angle) end
  if scale.x ~= 1 or scale.y ~= 1 then add(" scale(%g %g)", scale.x, scale.y) end
  add(' translate(%g %g)"', -pivot.x * w, -(1 - pivot.y) * h)
  if group then
    add(' opacity="%g"', group.alpha)
    if not group.blocksRaycasts then add(' pointer-events="none"') end
  end
  if tap and tap.enabled then
    tapped[#tapped + 1] = tap
    add(' data-tap="%d" cursor="pointer"', #tapped)
  end
  add(">")
  local shape = ('<rect width="%g" height="%g"'):format(math.max(0, w), math.max(0, h))
  local mask = go:GetComponent(Mask)
  local cut = mask or go:GetComponent(RectMask)
  for _, c in ipairs(own(go).components) do
    local of = kind(c)
    if of == Polygon then shape = outline(c, w, h) end
    if c.enabled and GRAPHICS[of] and not (mask and not mask.showMaskGraphic and of ~= Text) then
      local texture = of == RawImage and c.texture or of == Image and c.sprite and c.sprite.texture
      if of == Text then write(c, w, h)
      elseif of == RawImage and texture then part(c, w, h)
      elseif texture then picture(texture.url, c.color, w, h)
      elseif c.color.a > 0 then add("%s %s/>", shape, paint(c.color)) end
      if c.raycastTarget then add('%s fill="none" pointer-events="all"/>', shape) end
    end
  end
  if cut then
    clips = clips + 1
    add('<clipPath id="%s-clip-%d">%s/></clipPath><g clip-path="url(#%s-clip-%d)">', prefix, clips, shape, prefix, clips)
  end
  for _, child in ipairs(own(t).children) do draw(child) end
  add(cut and "</g></g>" or "</g>")
end

-- runs a file of the core, or a case
function run(name, source) return assert(load(source, "@" .. name .. ".lua"))() end

-- a case is { its width, its height, what draws it in a root of that size }, with x and y for where that is on the screen and
-- needs for the function of phigrospp.ui it's about when not every version has it: nothing is drawn without it
function start(name, source)
  local is = run(name, source)
  if is.needs and not phigrospp.ui[is.needs] then return end
  prefix, case = name, GameObject(name).transform
  case.pivot, case.sizeDelta, case.anchoredPosition = { 0, 0 }, { is[1], is[2] }, { is.x or 0, is.y or 0 }
  phigrospp.emit("load")
  phigrospp.emit("update") -- tells the scene
  phigrospp.resume(coroutine.create(is[3]), case, phigrospp.ui.menuFont())
  return { is[1], is[2], case.anchoredPosition.x, HEIGHT - case.anchoredPosition.y - is[2] }
end

local function orderOf(go)
  if go.transform == case then return -math.huge end
  local canvas = go:GetComponentInChildren(Canvas)
  return canvas and canvas.sortingOrder or 0
end

-- a frame at a time in seconds: the svg, or nothing when it's still the last one
function frame(time)
  clock = time
  phigrospp.emit("update")
  for _, o in ipairs(doomed) do if not own(o).dead then destroy(o) end end
  doomed = {}
  if not dirty then return end
  out, tapped, grips, later, filters, clips, dirty = {}, {}, {}, {}, {}, 0, false
  local shown = {}
  for _, go in ipairs(tops) do
    if not own(go).dead and not go.transform.parent then shown[#shown + 1] = go end
  end
  tops = shown
  local order = {}
  for i, go in ipairs(tops) do order[i] = { go = go, at = orderOf(go), i = i } end
  table.sort(order, function(a, b) if a.at ~= b.at then return a.at < b.at end return a.i < b.i end)
  for _, each in ipairs(order) do draw(each.go.transform) end
  for _, t in ipairs(later) do draw(t, true) end
  return table.concat(out)
end

function tap(id)
  local on = tapped[id]
  if kind(on) == Button then return clicked(on) end
  if kind(on) == Toggle then
    on.m_IsOn = not on.m_IsOn
    return
  end
  local typed = prompt(on.placeholder.text, on.text)
  on.isFocused = true
  phigrospp.emit("update")
  on.isFocused, on.wasCanceled = false, not typed
  if typed then on.text = on.characterLimit > 0 and typed:sub(1, (utf8.offset(typed, on.characterLimit + 1) or 0) - 1) or typed end
end

-- a finger down (0), moving (1) or lifted (3), from the bottom left of the screen, and whether it's on what a tap runs: a
-- button over a slider keeps it
local held
function touch(phase, x, y, on)
  finger = { m_FingerId = 0, m_Phase = phase, m_Position = { x = x, y = y } }
  phigrospp.emit("update")
  if phase == 0 then
    held = nil
    for _, grip in ipairs(grips) do
      if grip.enabled and il2cpp.alive(grip) and not (on and kind(grip) == Slider) and select(3, within(grip.transform, x, y)) then
        held = { grip = grip, x = x, y = y }
      end
    end
  end
  if held and il2cpp.alive(held.grip) and held.grip.enabled then
    held.grip:Drag(x, y, held.x, held.y)
    held.x, held.y = x, y
  end
  if phase == 3 then held = nil end
  finger = nil
end
