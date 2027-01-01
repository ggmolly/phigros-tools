local ui = phigrospp.ui

return { 940, 140, function(root, font)
  ui.timeline(root, "timeline", font, { 20, 0 }, 900, { length = 154, value = 42 })
end, needs = "timeline" }
