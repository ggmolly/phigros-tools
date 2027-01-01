local ui = phigrospp.ui

return { 1200, 500, function(root, font)
  ui.rows(root, "rows", font, { 0, 0 }, { 1200, 500 }, { width = 1000, height = 200, columns = 3, items = songs(),
    row = function(cell, item, width) ui.cover(cell, "cover", { 0, 200 }, { width, 200 }, item.id) end })
end }
