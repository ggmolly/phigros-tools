local ui = phigrospp.ui

return { 1200, 500, function(root, font)
  ui.rows(root, "rows", font, { 0, 0 }, { 1200, 500 }, { width = 1000, height = 96, items = {}, row = function() end,
    empty = "No favorite yet", icon = "star", action = { label = "Pick one", tap = function() end } })
end }
