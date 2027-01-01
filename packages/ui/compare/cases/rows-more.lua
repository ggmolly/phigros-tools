local ui = phigrospp.ui
local view = ui.view("more")
view.stage()

return { 1200, 500, function(root, font)
  ui.rows(root, "rows", font, { 0, 0 }, { 1200, 500 }, { width = 1000, height = 96,
    row = function(row, item) view.text(row, { 60, 48 }, 34, item) end,
    more = function(count)
      return { ("Row %d"):format(count + 1), ("Row %d"):format(count + 2) }, "Show more"
    end })
end }
