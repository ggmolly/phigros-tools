local ui = phigrospp.ui

return { 720, 160, function(root)
  local box = ui.rect(root, "box", { 0, 30 }, { 100, 100 }, ui.colours.gold, { 0, 0 })
  local function go(x)
    ui.animate(box, { to = { x = x, angle = x / 7, scale = x > 0 and 0.7 or 1 / 0.7 }, seconds = 1, ease = "both",
      done = function() go(-x) end })
  end
  go(600)
end }
