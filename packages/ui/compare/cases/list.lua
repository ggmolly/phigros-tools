local ui = phigrospp.ui

return { 1200, 500, function(root)
  local list, slope = ui.list(root, "list", { 0, 0 }, { 1200, 500 }, 1000), CS.SettingItemsManager.InverseSlope
  for i = 0, 11 do ui.bar(list.rows, "row", { -i * 108 * slope, -i * 108 }, { list.width, 96 }, ui.colours.faint) end
  list.content.sizeDelta = { 0, 12 * 108 }
end }
