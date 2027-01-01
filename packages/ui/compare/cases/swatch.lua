local ui = phigrospp.ui

return { 400, 80, function(root)
  ui.swatch(root, "swatch", { 20, 10 }, { 160, 56 }, ui.colours.gold)
  ui.swatch(root, "swatch", { 210, 10 }, { 160, 56 }, { 0.3, 0.7, 1, 0.5 })
end, needs = "swatch" }
