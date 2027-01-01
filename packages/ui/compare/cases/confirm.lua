local ui = phigrospp.ui

return { 1560, 560, function()
  ui.confirm({ title = "Delete replay", message = "It can't be brought back once it's gone.", yes = "Keep" })
end, x = 180, y = 260 }
