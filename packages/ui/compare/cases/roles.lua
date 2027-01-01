local ui = phigrospp.ui

return { 400, 60, function(root, font)
  ui.roles(root, "roles", font, { 20, 30 }, 44, { "admin", "supporter" })
end }
