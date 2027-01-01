local ui = phigrospp.ui
local view = ui.view("rows")
view.stage()

return { 1200, 500, function(root, font)
  ui.rows(root, "rows", font, { 0, 0 }, { 1200, 500 }, { width = 1000, height = 96, items = songs(), tap = function() end,
    row = function(row, item, width)
      ui.cover(row, "cover", { 0, 96 }, { 170, 96 }, item.id)
      view.text(row, { 200, 48 }, 34, item.name)
      view.text(row, { width - 30, 48 }, 28, item.composer, ui.colours.dim, 5, { 1, 0.5 }) -- MiddleRight
    end })
end }
