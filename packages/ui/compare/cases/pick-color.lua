local ui = phigrospp.ui

return { 1560, 960, function()
  ui.pickColour({ title = "Color of the line", value = ui.colours.gold, none = "The game's own" })
end, x = 180, y = 60, needs = "pickColour" }
