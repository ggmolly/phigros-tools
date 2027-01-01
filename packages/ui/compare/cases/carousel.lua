local ui = phigrospp.ui

return { 1920, 620, function(root)
  local list = songs()
  ui.carousel(root, "carousel", { 0, 310 }, { 1920, 560 }, { count = #list, width = 800,
    card = function(card, i) ui.cover(card, "cover", { 0, 560 }, { 800, 560 }, list[i].id, nil, true) end })
end }
