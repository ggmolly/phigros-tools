local ui = phigrospp.ui

return { 1920, 1080, function()
  local canvas = ui.screen("panel", 50)
  local panel = ui.panel(canvas, "panel", nil, 0.6)
  ui.rect(panel.transform, "box", { 200, 200 }, { 600, 400 }, ui.colours.faint, { 0, 0 })
end, x = 0, y = 0 }
