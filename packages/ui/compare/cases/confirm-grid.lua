local ui = phigrospp.ui

return { 1560, 700, function()
  local cells = {}
  for i = 1, 8 do cells[i] = ("Cell %d"):format(i) end
  ui.confirm({ title = "Grid", message = "Cells in aligned columns.", grid = { cells = cells, columns = 4 }, yes = "OK", no = false })
end, x = 180, y = 190 }
