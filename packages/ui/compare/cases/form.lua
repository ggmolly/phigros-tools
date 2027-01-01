local ui = phigrospp.ui

return { 1560, 760, function()
  local is = phigrospp.is
  ui.form({ title = "New practice", yes = "Create", fields = {
    { key = "name", label = "Name", is = is.text():min(3):max(20) },
    { key = "speed", label = "Speed", is = is.number(0.5, 2):step(0.05):unit("x"), value = 1 },
  } })
end, x = 180, y = 160, needs = "form" }
