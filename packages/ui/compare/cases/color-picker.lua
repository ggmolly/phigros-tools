local ui = phigrospp.ui

return { 900, 520, function(root, font)
  ui.colourPicker(root, "picker", font, { 20, 10 }, 860, { value = ui.colours.gold, alpha = true })
end, needs = "colourPicker" }
