local ui = phigrospp.ui

return { 900, 96, function(root, font)
  ui.player(root, "player", font, { 0, 48 }, 96, { name = "ggmolly", number = 42, avatar = "Introduction",
    roles = { "admin", "supporter" } })
end }
