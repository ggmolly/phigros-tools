local ui = phigrospp.ui
local view = ui.view("tiles")
view.stage()

return { 900, 130, function(root)
  view.tiles(root, { 20, 130 }, 860, { { "Umbrella", "Charter", 2 }, { "98.52%", "Accuracy" }, { "15.8", "Level" } })
end }
