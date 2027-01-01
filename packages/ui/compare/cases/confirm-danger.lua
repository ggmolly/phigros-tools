local ui = phigrospp.ui

return { 1560, 560, function()
  ui.confirm({ title = "Delete everything?", message = "The choice can't be undone.", yes = "Delete", danger = true })
end, x = 180, y = 260 }
