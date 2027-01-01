local ui = phigrospp.ui

return { 1560, 840, function()
  ui.choose("ggmolly#0042", {
    { icon = "eye", label = "Watch", colour = ui.colours.green, value = "watch" },
    { icon = "users", label = "Profile", colour = ui.colours.HD, value = "profile" },
    { icon = "x", label = "Remove", colour = ui.colours.red, value = "remove" },
  })
end, x = 180, y = 120 }
