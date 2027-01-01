local ui = phigrospp.ui

return { 1560, 560, function()
  ui.confirm({ title = "Done", message = "The popup only tells something.", yes = "OK", no = false })
end, x = 180, y = 260 }
