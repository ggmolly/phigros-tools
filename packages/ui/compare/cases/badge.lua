local ui = phigrospp.ui
local view = ui.view("badge")
view.stage()

return { 720, 96, function(root)
  local row = ui.bar(root, "row", { 0, 96 }, { 720, 96 }, ui.colours.faint)
  view.badge(row.transform, { 120, 96 }, "trophy", ui.colours.gold)
end }
