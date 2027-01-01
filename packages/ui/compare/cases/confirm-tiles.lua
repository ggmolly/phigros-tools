local ui = phigrospp.ui

return { 1560, 800, function()
  local lit, cells = { true }, {}
  for i, name in ipairs({ "star", "trophy", "clock" }) do
    cells[i] = { icon = ui.icon(name), label = name, colour = ui.colours.gold, tap = function() lit[i] = not lit[i] end,
      on = function() return lit[i] end, note = function() return lit[i] and "on" or "off" end }
  end
  ui.confirm({ title = "Tiles", message = "Each one runs its function when tapped.", yes = "Done", no = false,
    grid = { cells = cells, columns = 3, height = 190, about = function()
      return { icon = ui.icon("star"), colour = ui.colours.gold, label = "Star", note = lit[1] and "on" or "off", text = "Keeps the song at the top." }
    end } })
end, x = 180, y = 140 }
