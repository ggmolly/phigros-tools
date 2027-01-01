local ui = phigrospp.ui

return { 1200, 300, function(root, font)
  ui.rows(root, "rows", font, { 0, 0 }, { 1200, 300 }, { width = 1000, height = 96, row = function() end })
end }
