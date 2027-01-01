local ui = phigrospp.ui

return { 480, 130, function(root, font)
  local rks = ui.text(ui.group(ui.group(root, "bar"), "player"), "rks", font, { 440, 100 }, { 200, 40 }, 36, 5, { 1, 0.5 }) -- MiddleRight
  rks.text = "16.12"
  ui.chip(rks, "chip", "3 plays today", 0)
end }
