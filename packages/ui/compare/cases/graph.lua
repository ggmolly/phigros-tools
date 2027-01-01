local ui = phigrospp.ui

return { 900, 300, function(root, font)
  ui.graph(root, "graph", font, { 0, 0 }, { 900, 300 }, { values = { 92.1, 94.6, 93.8, 97.9, 99.2 } })
end, needs = "graph" }
