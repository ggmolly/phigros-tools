local ui = phigrospp.ui

return { 720, 96, function(root, font)
  ui.slider(root, "range", font, { 0, 0 }, 720, { min = 1, max = 18, values = { 6, 13 }, change = function() end })
end }
