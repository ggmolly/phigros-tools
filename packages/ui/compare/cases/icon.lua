local ui = phigrospp.ui
local view = ui.view("icon")
view.stage()

return { 720, 96, function(root)
  for i, name in ipairs({ "star", "trophy", "clock", "search", "play", "pencil", "users", "lock" }) do
    view.icon(root, { (i - 1) * 88 + 40, 48 }, 64, name, i == 1 and ui.colours.gold or nil)
  end
end }
