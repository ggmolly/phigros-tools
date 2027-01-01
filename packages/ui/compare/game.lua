-- what the Lua of phigrospp.ui asks of the game and of Phigros++'s core, as little as the cases need: its classes, its
-- screens made of prefabs.lua, a few songs and a player

local UE = CS.UnityEngine
local UI, Polygon = UE.UI, CS.Lean.Gui.LeanPolygon
local FONT = "Saira"
local SLOPE = math.tan(math.rad(15))
-- what the game writes in place of its keys and of the Chinese it's made in
local ENGLISH = { ["\\SortTypeTipText"] = "Sort by", ["默认"] = "Default", ["\\SettingInSongSelect"] = "Settings",
  ["\\RandomInSongSelect"] = "Random", ["谱面延时"] = "Chart Offset", ["*请调节至第三拍的声音与按键音恰好重合的状态"] = "*Please adjust so that every 3rd beat syncs with the hitsound",
  ["游玩"] = "Gameplay", ["账号与统计"] = "Profile",
  ["其他"] = "Misc.", ["音频问题疑难解答"] = "Audio Troubleshooting" }

for _, name in ipairs({ "SongSelector", "ChapterSelector", "Chapter8SelectMusicControl", "LevelOverControl", "LevelControl",
  "ProgressControl", "Setting", "SettingTabController", "SettingTabSliderController", "ScoreControl", "PlayerBarControl" }) do
  CS[name] = strict(name, {})
end
put(UE.Font, { own = {}, name = "Source Han Sans & Saira Hybrid-Regular" })

local function component(name, fields, is)
  is = is or {}
  is.parent, is.fields = UE.Component, fields
  return class(name, is)
end

local SONGS = {
  { id = "Glaciaxion.SunsetRay.0", name = "Glaciaxion", composer = "SunsetRay",
    charts = { EZ = { constant = 1 }, HD = { constant = 6.5 }, IN = { constant = 12.6 } } },
  { id = "Credits.Frums.0", name = "Credits", composer = "Frums",
    charts = { EZ = { constant = 1.5 }, HD = { constant = 8.2 }, IN = { constant = 13.7 } } },
  { id = "Igallta.SeURa.0", name = "Igallta", composer = "Se-U-Ra",
    charts = { EZ = { constant = 7.5 }, HD = { constant = 12.1 }, IN = { constant = 15.7 }, AT = { constant = 16.7 } } },
  { id = "DistortedFate.Sakuzyo.0", name = "Distorted Fate", composer = "Sakuzyo",
    charts = { EZ = { constant = 5.5 }, HD = { constant = 12 }, IN = { constant = 15.3 }, AT = { constant = 16.9 } } },
}
function songs() return SONGS end
function song(id)
  for _, each in ipairs(SONGS) do if each.id == id then return each end end
end

local AVATARS = { Introduction = true, Aphasia = true, AprilFoolGino = true }
local function cover(id) return ("/covers/%s.avif"):format(id:gsub("%.0$", "")) end
CS.IdBuilder = { BuildCoverImageId = cover, BuildLowResImageId = cover, BuildBlurImageId = cover,
  BuildBlurBackgroundImageId = function() return cover(SONGS[1].id) end }
CS.GameInformation = { nowChapterCode = "AllSong" }
CS.AddressableImageLoader = component("AddressableImageLoader", { disappearBeforeLoaded = false, ImageLoaded = true }, {
  set = { Code = function(loader, url) loader:GetComponent(UI.Image).sprite = sprited(pictured(url)) end } })
CS.GetCollectionControl = strict("GetCollectionControl", {})
put(CS.GetCollectionControl, { own = {}, Avatars = {
  ContainsKey = function(_, key) return AVATARS[key] end,
  get_Item = function(_, key) return { addressableKey = ("/avatars/%s.avif"):format(key) } end,
} })
CS.Loading, CS.SEPlayer = { IsActive = false }, { Play = { Invoke = function() end } }
UE.Application = { OpenURL = print }
-- a clip is only seen as the picture beside it
UE.Video = { VideoPlayer = component("VideoPlayer", { playOnAwake = true, renderMode = 0, isLooping = false, url = "",
  isPrepared = true }, { get = { texture = function(player) return pictured((player.url:gsub("%.%w+$", ".avif"))) end },
  methods = { Prepare = function() end, Play = function() end } }) }

-- the animators of the settings screen's tabs and pages
UE.Animator = component("Animator", {}, { methods = { SetBool = function(a, name, on)
  if name == "Hide" then
    local group = a:GetComponent(UE.CanvasGroup)
    group.alpha, group.blocksRaycasts = on and 0 or 1, not on
  else
    a:GetComponent(UI.Text).color = on and { 0, 0, 0, 1 } or { 1, 1, 1, 1 }
    a.transform.localScale = on and { 1, 1, 1 } or { 0.8, 0.8, 1 }
  end
end } })
local Translated = component("MultiLanguageFromTextBase", {})
UI.MultiLanguageFromTextBase = Translated

CS.ConfirmationPopup = component("ConfirmationPopup", {})
CS.SongListItem = component("SongListItem", { songName = NONE, difficulty = NONE, locked = NONE, ratingDisplayController = NONE },
  { methods = { SetRatingWithScore = function(item, ...) item.ratingDisplayController:SetRatingWithScore(...) end } })
local GRADES = { 700000, 820000, 880000, 920000, 960000 } -- the least scores of C, B, A, S and V
CS.RatingDisplayController = component("RatingDisplayController", { ratingObjects = NONE, rating = 0 }, { methods = {
  SetRating = function(c, rating)
    for i = 0, #c.ratingObjects - 1 do c.ratingObjects[i]:SetActive(i == rating) end
    c.rating = rating
  end,
  SetRatingWithScore = function(c, score, fc)
    local rating = score == 1000000 and 7 or fc and 6 or 0
    for i, least in ipairs(GRADES) do if rating < 6 and score >= least then rating = i end end
    c:SetRating(rating)
  end,
} })

local prefabs = run("prefabs", PREFABS)
local KINDS = { CanvasGroup = UE.CanvasGroup, Canvas = UE.Canvas, Animator = UE.Animator, Button = UI.Button, Slider = UI.Slider,
  Toggle = UI.Toggle, Mask = UI.Mask, RectMask2D = UI.RectMask2D, ScrollRect = UI.ScrollRect }

-- an object of prefabs.lua and what it holds
local function make(of, parent)
  local go = UE.GameObject(of[1])
  local t, box = go.transform, of[2]
  if parent then t:SetParent(parent, false) end
  if box then
    t.anchorMin, t.anchorMax, t.pivot = { box[1], box[2] }, { box[3], box[4] }, { box[5], box[6] }
    t.anchoredPosition, t.sizeDelta = { box[7], box[8] }, { box[9], box[10] }
  end
  if of.scale then t.localScale = of.scale end
  if of.hidden then go:SetActive(false) end
  if of.image then
    local image = go:AddComponent(UI.Image)
    image.color, image.enabled = of.image[1], not of.image.off
    if of.image[2] then image.sprite = sprited(pictured(prefabs.sprites[of.image[2]])) end
  elseif of.polygon then
    local shape = go:AddComponent(Polygon)
    shape.color = of.polygon[1]
    for _, point in ipairs(of.polygon[2]) do shape.Points:Add(point) end
  elseif of.text then
    local text, is = go:AddComponent(UI.Text), of.text
    text.text, text.color, text.font, text.fontSize, text.fontStyle = ENGLISH[is[1]] or is[1], is[2], FONT, is.size, is.style
    text.alignment, text.horizontalOverflow, text.resizeTextForBestFit = is.align, is.over, is.fit or false
    if is[1]:find("^\\") then go:AddComponent(Translated) end
  end
  for name, kind in pairs(KINDS) do
    if of[name] then
      local made = go:AddComponent(kind)
      if name == "CanvasGroup" then made.alpha = of[name] end
      if of[name] == "hidden" then made.showMaskGraphic = false end
      if name == "Canvas" then
        go:AddComponent(UI.CanvasScaler)
        -- the game gives a canvas that isn't in another one the screen's size
        if not (parent and parent:GetComponentInParent(UE.Canvas)) then
          t.pivot, t.sizeDelta, t.anchoredPosition = { 0.5, 0.5 }, { WIDTH, HEIGHT }, { WIDTH / 2, HEIGHT / 2 }
        end
      end
    end
  end
  for i = 3, #of do make(of[i], t) end
  return go
end

local function textOf(t, path) return t:Find(path):GetComponent(UI.Text) end
local function graded(ratings)
  local grades = {}
  for i = 0, ratings.childCount - 1 do grades[i + 1] = ratings:GetChild(i).gameObject end
  local control = ratings.gameObject:AddComponent(CS.RatingDisplayController)
  control.ratingObjects = array(grades)
  return control
end

do
  local popup = make(prefabs.popup)
  asset(popup)
  put(CS.ConfirmationPopup, popup:AddComponent(CS.ConfirmationPopup))
end

-- the song list on its first song. its one row is out of sight, a page shows copies of it
local function songList()
  local buttons, content = make(prefabs.songButtons).transform, make(prefabs.songContent).transform
  local row = make(prefabs.songRow, content:Find("upSideMask/UpSideSongSlider/content"))
  local item, t = row:AddComponent(CS.SongListItem), row.transform
  item.songName, item.difficulty, item.locked = textOf(t, "SongName"), textOf(t, "Difficulty"), t:Find("Locked").gameObject
  item.ratingDisplayController = graded(t:Find("Ratings"))
  t.anchoredPosition = { 0, 2 * HEIGHT }
  local info, selected = content:Find("SongCoverPanel"), content:Find("StartInfos/SelectedSong")
  info:Find("RecordInfo").gameObject:SetActive(true)
  textOf(info, "RecordInfo/Normal/Score").text, textOf(info, "RecordInfo/Normal/acc").text = "0987654", "99.12%"
  graded(info:Find("RecordInfo/Normal/Ratings")):SetRating(5)
  for i, level in ipairs({ "EZ", "HD", "IN", "AT" }) do
    local button, chart = info:Find("LevelBar/" .. level), SONGS[1].charts[level]
    button.anchoredPosition = { 58 + (i - 1) * 77, 0 }
    button.gameObject:SetActive(chart ~= nil)
    if chart then textOf(button, "Difficulty").text, textOf(button, "LevelText").text = ("%d"):format(chart.constant // 1), level end
  end
  info:Find("SelectedLevel").anchoredPosition = { 58 + 2 * 77, 0 }
  info:Find("SelectedLevel"):GetComponent(Polygon).color = phigrospp.ui.colours.IN
  textOf(info, "SelectedLevel/Difficulty").text, textOf(info, "SelectedLevel/LevelText").text = "12", "IN"
  info:Find("Mirror").sizeDelta = { textOf(info, "Mirror").preferredWidth, 50 }
  textOf(selected, "SongName").text, textOf(selected, "Artist").text = SONGS[1].name, SONGS[1].composer
  textOf(selected, "Level/Difficulty").text, textOf(selected, "Level/LevelText").text = "12", "IN"
  local art = phigrospp.ui.place(content:Find("StartInfos/SongsCover"), "Art", UI.Image, { 0, 0 }, { 975.6, 514.5 }, { 0, 0 })
  art.sprite = sprited(pictured(cover(SONGS[1].id)))
  local list = strict("SongSelector", { own = {}, startButton = buttons:Find("Play"):GetComponent(UI.Button), topBar = content:Find("TopBar"),
    mirrorTextSize = textOf(info, "Mirror"), locked = selected:Find("Level/Locked").gameObject, nowSong = 0, nowLevel = 2,
    enabled = true, onStart = false, moved = false,
    SongItems = { _size = 1, _items = { [0] = { songInfo = { songsId = SONGS[1].id, levels = { [0] = "EZ", "HD", "IN" } } } } } })
  put(CS.SongSelector, list)
end

local function chapters()
  local canvas = UE.GameObject("Canvas")
  canvas:AddComponent(UE.Canvas)
  make(prefabs.collectionTab, canvas.transform)
  put(CS.ChapterSelector, { own = {}, nowLevel = { font = FONT }, _nowBackgroundIndex = 1, background = { { Code = cover(SONGS[1].id) } } })
  local settings = make(prefabs.settingsTab, canvas.transform)
  rawset(UE.GameObject, "Find", function(path) return path == "Canvas/Settings" and settings or nil end)
end

local function result()
  local canvas = UE.GameObject("Canvas (1)")
  canvas:AddComponent(UE.Canvas)
  local retry = make(prefabs.retry, canvas.transform)
  retry.transform.anchoredPosition = { 0, -10 } -- once it slid in
  put(CS.LevelOverControl, { own = {}, retryButton = retry:GetComponent(UI.Button), songsName = { font = FONT },
    _unlockBossSong = false, petrichorEnteredBaselineChallenge = false })
end

-- the rows of the game's settings: what its Add functions give, its items placed down the slant
CS.SettingItem = component("SettingItem", {})
local function titled(item, value) item.title.text = value.english end
local function row(name, get, set)
  return class(name, { parent = CS.SettingItem, fields = { title = NONE, button = NONE, toggle = NONE, slider = NONE },
    get = { Value = get }, set = { Value = set }, methods = { SetTitle = titled } })
end
local ButtonRow = row("ButtonSettingItem")
local function show(toggle)
  local on, t = toggle.m_IsOn, toggle.transform
  t:Find("Slider").anchoredPosition = { on and 30 or -30, 0 }
  t:Find("OnIcon").gameObject:SetActive(on)
end
local ToggleRow = row("ToggleSettingItem", function(item) return item.toggle.m_IsOn end,
  function(item, on) item.toggle.m_IsOn = on end)
local SliderRow = row("SliderSettingItem", function(item) return item.slider.value end,
  function(item, value) item.slider.value = value end)

local managers, toggles = {}, {}
CS.SettingItemsManager = component("SettingItemsManager", { viewport = NONE, content = NONE, itemsHolder = NONE, offset = 0,
  buttonPrefab = NONE, sliderPrefab = NONE, togglePrefab = NONE }, { methods = {
  new = function(manager) managers[#managers + 1] = manager end,
  Add = function(manager, prefab, kind, title, control, of)
    local go = UE.Object.Instantiate(prefab, manager.itemsHolder, false)
    local item = go:AddComponent(kind)
    item.title, item[control] = textOf(go.transform, title), go.transform:Find(of):GetComponent(UI[of])
    return item
  end,
  AddButton = function(manager, title)
    local item = manager:Add(manager.buttonPrefab, ButtonRow, "Button/Text", "button", "Button")
    item:SetTitle(title)
    return item
  end,
  AddToggle = function(manager, title, on)
    local item = manager:Add(manager.togglePrefab, ToggleRow, "Title", "toggle", "Toggle")
    item:SetTitle(title)
    item.Value = on
    toggles[#toggles + 1] = item.toggle
    return item
  end,
  AddSlider = function(manager, title, value, min, max, whole)
    local item = manager:Add(manager.sliderPrefab, SliderRow, "Title", "slider", "Slider")
    item:SetTitle(title)
    item.slider.minValue, item.slider.maxValue, item.slider.wholeNumbers = min, max, whole
    item.Value = value
    return item
  end,
  -- as the game's own does
  RefreshItems = function(manager)
    local holder, y, viewport = manager.itemsHolder, 0, manager.viewport
    manager.offset = viewport.rect.m_Height * SLOPE / 2
    for i = 0, holder.childCount - 1 do
      local item = holder:GetChild(i)
      if item.gameObject.activeSelf and item:GetComponent(CS.SettingItem) then
        item.anchorMin, item.anchorMax, item.pivot = { 0, 1 }, { 1, 1 }, { 0, 1 }
        item.anchoredPosition = { -y * SLOPE, -y }
        y = y + item.sizeDelta.y
      end
    end
    viewport.sizeDelta = { manager.offset, -65 }
    manager.content.sizeDelta, holder.sizeDelta = { -manager.offset, y }, { -manager.offset, y }
    manager:RefreshPosition()
  end,
  RefreshPosition = function(manager)
    manager.itemsHolder.anchoredPosition = { manager.content.anchoredPosition.y * SLOPE + manager.offset, 0 }
  end,
} })
rawset(CS.SettingItemsManager, "InverseSlope", SLOPE)
CS.SettingFrameScrollControl = component("SettingFrameScrollControl", {})
CS.Phigros2 = { Utils = { MultiLanguageText = { MultiLanguageTextString = function() return {} end } } }

put(CS.ScoreControl, { score = { font = FONT } })

local PADDING, SPACING = 60, 120 -- of the settings' tabs, read in the game
local function settings()
  local canvas = make(prefabs.settings).transform
  local frames, tabs = canvas:Find("FrameContainer/Frames"), canvas:Find("TabBar/Tabs")
  local frame, board = canvas:Find("FrameContainer"), canvas:Find("TabBar")
  local highlight, play = canvas:Find("TabBar/Slider"), frames:Find("Play")
  local viewport = play:Find("Scroll View/Viewport")
  play.gameObject:AddComponent(UE.Animator)
  local manager = viewport:Find("Content").gameObject:AddComponent(CS.SettingItemsManager)
  manager.viewport, manager.content, manager.itemsHolder = viewport, viewport:Find("Content"), viewport:Find("Content/Items")
  for field, name in pairs({ buttonPrefab = "settingButton", sliderPrefab = "settingSlider", togglePrefab = "settingToggle" }) do
    manager[field] = make(prefabs[name])
    asset(manager[field])
  end
  table.remove(managers)
  local scroll = play:Find("Scroll View"):GetComponent(UI.ScrollRect)
  scroll.viewport, scroll.content, scroll.horizontal = viewport, viewport:Find("Content"), false
  local options = frames:Find("Others/Scroll View/Viewport/Content/Items/Options/AudioFix/Title"):GetComponent(UI.Text)

  local bar, screen = { paddingLeft = PADDING, gameObject = tabs.gameObject, transform = tabs }, { currentTab = 0 }
  local function animators(t, names)
    local found = {}
    for i, name in ipairs(names) do found[i] = (name and t:Find(name) or t:GetChild(i - 1)):GetComponent(UE.Animator) end
    return array(found)
  end
  screen.tabAnimators, screen.frameAnimators = animators(tabs, { false, false, false }), animators(frames, { "Play", "Stats", "Others" })
  screen.tabScrollContents, bar.tabTitles = array({ 0, 0, 0 }), array({ 0, 0, 0 })
  screen.settingItemsManager, screen.audioFixText = manager, options
  screen.offsetSlider = manager.itemsHolder:Find("Offset/OffsetSetting/OffsetSettingSlider"):GetComponent(UI.Slider)
  manager.itemsHolder:Find("Offset").gameObject:AddComponent(CS.SettingItem)
  screen.offsetSlider.minValue, screen.offsetSlider.maxValue = -400, 600
  screen.offsetSlider.value = 0
  textOf(manager.itemsHolder, "Offset/OffsetText").text = "0ms"
  manager.itemsHolder:Find("Offset/OffsetSettingTipText (1)").gameObject:SetActive(false)
  screen.sliderController = { defaultTarget = tabs:GetChild(0) }
  function screen:ChangeTab(index)
    self.currentTab = index
    for i = 0, #self.tabAnimators - 1 do
      self.tabAnimators[i]:SetBool("Selected", i == index)
      self.frameAnimators[i]:SetBool("Hide", i ~= index)
    end
    -- the panel is cut for the preview of the notes, which only is on the first tab
    local cut = index == 0 and 0.36 or 0
    frame.anchorMin, frame.anchorMax, board.anchorMax = { -cut, 0 }, { 1 - cut, 1 }, { 1 - cut, 1 }
    local tab = self.tabAnimators[index]
    highlight.anchoredPosition = { tab.transform.anchoredPosition.x, 0 }
    highlight.sizeDelta = { tab:GetComponent(UI.Text).preferredWidth, 0 }
  end
  function bar:Refresh()
    local x = self.paddingLeft
    for i = 0, tabs.childCount - 1 do
      local tab = tabs:GetChild(i)
      local wide = tab:GetComponent(UI.Text).preferredWidth
      tab.anchoredPosition, tab.sizeDelta = { x + wide / 2, 0 }, { wide, tab.sizeDelta.y }
      x = x + wide + SPACING
    end
    screen:ChangeTab(screen.currentTab)
  end
  -- what's given to them in Lua starts at 1, as the arrays il2cpp makes of it don't
  local function arrays(of)
    local held = {}
    for key, value in pairs(of) do held[key] = value end
    for key in pairs(held) do of[key] = nil end
    of.own = {}
    return setmetatable(of, { __index = held, __newindex = function(_, key, value)
      held[key] = type(value) == "table" and value[1] ~= nil and array(value) or value
    end })
  end
  arrays(screen)
  arrays(bar)
  put(CS.SettingTabController, bar)
  put(CS.SettingTabSliderController, highlight)
  put(CS.Setting, screen)
  for i = 0, 2 do
    local button = tabs:GetChild(i):Find("Button"):GetComponent(UI.Button)
    button.onClick.m_PersistentCalls.m_Calls._items = { [0] = { m_Arguments = { m_IntArgument = i } } }
  end
  bar:Refresh()
end

local SCREENS = { SongSelector = songList, ChapterSelector = chapters, LevelOver = result, Setting = settings, Level = function() end }
-- puts the game on one of its screens, on a tab of its settings
function visit(name, tab)
  SCREENS[name]()
  enter(name)
  phigrospp.emit("update") -- tells the scene
  if not tab then return end
  local screen = UE.Object.FindObjectOfType(CS.Setting)
  for i = 0, #screen.tabAnimators - 1 do
    if screen.tabAnimators[i]:GetComponent(UI.Text).text == tab then screen:ChangeTab(i) end
  end
end

local handlers, hooked = { update = {} }, {}
function on(event, fn)
  handlers[event] = handlers[event] or {}
  table.insert(handlers[event], fn)
  return fn
end
function hook(_, method, calls) hooked[method] = calls end
-- a tap on a button: what Lua gave it, or the game's own, which here only are the tabs of the settings
function clicked(button)
  hooked.OnPointerClick.before(button)
  local calls = rawget(button.onClick.m_PersistentCalls.m_Calls, "_items")
  if calls then UE.Object.FindObjectOfType(CS.Setting):ChangeTab(calls[0].m_Arguments.m_IntArgument) end
end
on("scene", function(name) if name == "Setting" then hooked.Start.after(UE.Object.FindObjectOfType(CS.Setting)) end end)
on("update", function()
  for _, manager in ipairs(managers) do if il2cpp.alive(manager) then manager:RefreshPosition() end end
  for _, toggle in ipairs(toggles) do if il2cpp.alive(toggle) then show(toggle) end end
end)

local chart -- the one playing
function records() return { { id = SONGS[3].id, difficulty = "AT", score = 987654, accuracy = 99.12, fc = false } } end
function playing() return chart end
function play(id, level) chart = { id = id, difficulty = level, name = song(id).name } end
function replaying() return false end
function touches() return {} end

-- what phigros.tools answers
local ANSWERS = { ["/api/roles"] = { { role = "admin", label = "ADMIN", colour = "#c43a33" },
  { role = "supporter", label = "<3", colour = "#d63384" } } }

phigrospp = strict("phigrospp", {
  root = "", site = "", version = "1.4.0", evaluated = false, reloaded = false, bundle = {}, platform = "android",
  samuelle = { held = false, is = function() return false end, owns = function() return false end },
  json = { decode = function(body) return body end, encode = function(value) return value end },
  dev = function() return false end,
  exists = function() return false end,
  write = function() end,
  repo = function() end,
  tag = function() return "ggmolly#0042" end,
  previewing = function() return false end,
  unlocked = function() return true end,
  level = function(constant) return ("%d"):format(constant // 1) end,
  find = function(t, path) return t:Find(path) or error("no child " .. path, 2) end,
  fault = function(err, co) return co and debug.traceback(co, err) or debug.traceback(err, 2) end,
  emit = function(event, ...) for _, fn in ipairs(handlers[event] or {}) do fn(...) end end,
  -- a path that isn't an answer is a picture's, whose bytes are its url (see pictured)
  request = function(_, path, _, done)
    if done then return done(200, ANSWERS[path] or path) end
    return 200, ANSWERS[path] or path
  end,
  resume = function(co, ...)
    local ok, err = coroutine.resume(co, ...)
    if not ok then error(debug.traceback(co, err), 0) end
  end,
  wait = function(start)
    local co, answer, waiting = coroutine.running(), nil, false
    start(function(...)
      answer = answer or table.pack(...)
      if waiting then phigrospp.resume(co) end
    end)
    waiting = true
    while not answer do coroutine.yield() end
    return table.unpack(answer, 1, answer.n)
  end,
})
-- the player's own replays, which picker.lua and modifiers.lua are about, aren't drawn here
phigrospp.replay, phigrospp.charts = {}, { songs = function() return {} end, custom = function() return false end }
phigrospp.rules = { list = { { id = "EZ", bit = 2, kind = 0 }, { id = "HR", bit = 16, kind = 1 }, { id = "HT", bit = 256, kind = 0 },
  { id = "NC", bit = 512, kind = 1 }, { id = "HD", bit = 8, kind = 1 }, { id = "FL", bit = 1024, kind = 1 },
  { id = "SD", bit = 32, kind = 1 }, { id = "PF", bit = 16384, kind = 1 }, { id = "RD", bit = 2097152, kind = 2 } },
  random = function() end, lanes = function() end, total = function() end, ratio = function() return 1, 1 end }
put(CS.ProgressControl, { _inChallengeMode = false })
