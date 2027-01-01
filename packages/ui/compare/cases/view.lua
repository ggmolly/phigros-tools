local ui = phigrospp.ui
local view = ui.view("view")

return { 1920, 1080, function()
  view.show("room")
  view.backdrop("Glaciaxion.SunsetRay.0")
  view.part("all", "", function(root)
    view.back(root, view.hide)
    view.text(root, { 220, view.top }, 48, "Room")
    view.action(root, { view.width - 440, 110 }, 380, "Start", function() end, ui.colours.green)
  end)
end, x = 0, y = 0 }
