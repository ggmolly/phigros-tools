local ui = phigrospp.ui

return { 900, 190, function(root, font)
  ui.slider(root, "range", font, { 0, 0 }, 900, { min = 1, max = 18, values = { 6, 13 }, text = tostring,
    change = function() end })
end }
