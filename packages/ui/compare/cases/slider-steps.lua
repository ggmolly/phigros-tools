local ui = phigrospp.ui

return { 900, 190, function(root, font)
  ui.slider(root, "slider", font, { 0, 0 }, 900, { min = 0, max = 10, values = { 5 }, text = tostring, change = function() end })
end }
