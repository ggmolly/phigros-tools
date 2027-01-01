local ui = phigrospp.ui
local view = ui.view("plate")
view.stage()

return { 720, 44, function(root)
  for i, level in ipairs({ "EZ", "HD", "IN", "AT" }) do
    view.plate(root, { (i - 1) * 140 + 20, 44 }, { 116, 44 }, ui.colours[level], 26, level)
  end
end }
