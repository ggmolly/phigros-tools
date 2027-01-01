play("Glaciaxion.SunsetRay.0", "IN")
phigrospp.emit("finish")
visit("LevelOver")

local ui = phigrospp.ui

return { 900, 180, function()
  ui.againButton("Hard Rock", function() end)
end, x = 0, y = 900 }
