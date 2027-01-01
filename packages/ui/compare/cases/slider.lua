return { 720, 96, function(root, font)
  phigrospp.ui.slider(root, "slider", font, { 0, 0 }, 720, { min = 0, max = 10, values = { 5 }, change = function() end })
end }
