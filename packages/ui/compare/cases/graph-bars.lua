local ui = phigrospp.ui

return { 900, 360, function(root, font)
  ui.graph(root, "graph", font, { 0, 0 }, { 900, 360 }, { stack = true, series = {
    { kind = "bars", label = "IN", values = { 4, 7, 2 }, colour = ui.colours.IN },
    { kind = "bars", label = "HD", values = { 2, 1, 5 }, colour = ui.colours.HD },
  }, x = { text = function(day) return ({ "Mon", "Tue", "Wed" })[day] or "" end }, marks = { { y = 6, label = "Goal" } } })
end, needs = "graph" }
