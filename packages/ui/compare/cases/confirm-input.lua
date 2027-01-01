local ui = phigrospp.ui

return { 1560, 700, function()
  ui.confirm({ title = "Rename", message = "What's its new name?", input = "Name", yes = "OK" })
end, x = 180, y = 190 }
