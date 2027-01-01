local ui = phigrospp.ui

return { 1100, 700, function(root, font)
  local is = phigrospp.is
  ui.fields(root, "fields", font, { 0, 0 }, { 1100, 700 }, { fill = true, fields = {
    { key = "name", label = "Name", is = is.text():min(3):max(20), placeholder = "Warmup" },
    { key = "speed", label = "Speed", is = is.number(0.5, 2):step(0.05):unit("x"), value = 1 },
    { key = "count", label = "Count in", is = is.boolean(), hint = "Four beats before the song", value = true },
    { key = "mode", label = "Mode", is = is.one({ "Loop", "Once" }), value = "Loop" },
    { key = "colour", label = "Color", is = is.colour():optional(), value = ui.colours.gold },
  } })
end, needs = "fields" }
