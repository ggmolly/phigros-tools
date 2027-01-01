local ui = phigrospp.ui

return { 940, 180, function(root, font)
  ui.timeline(root, "timeline", font, { 20, 0 }, 900, { length = 154, section = true, apart = 1,
    handles = { { value = 20, label = "Start" }, { value = 60, label = "End" } }, marks = { { at = 90, to = 120, label = "Chorus" } } })
end, needs = "timeline" }
