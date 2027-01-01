local ui = phigrospp.ui

return { 1920, 300, function()
  play("Glaciaxion.SunsetRay.0", "IN")
  visit("Level")
  local left, right = ui.hud("left"), ui.hud("right")
  phigrospp.emit("song", playing())
  left("Practice 1.25x", ui.colours.gold)
  right("3 misses", ui.colours.red)
end, x = 0, y = 780 }
