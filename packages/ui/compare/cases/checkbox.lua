local ui = phigrospp.ui

return { 420, 60, function(root, font)
  local on, tick = true, nil
  tick = ui.checkbox(root, "checkbox", font, { 400, 30 }, 36, "Spectators", on, function()
    on = not on
    tick(on)
  end)
end }
