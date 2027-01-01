local ui = phigrospp.ui
local view = ui.view("text")
view.stage()

return { 720, 96, function(root)
  view.text(root, { 0, 48 }, 40, "Glaciaxion")
  view.text(root, { 720, 48 }, 30, "SunsetRay", ui.colours.dim, 5, { 1, 0.5 }) -- MiddleRight
end }
