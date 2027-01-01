local view = phigrospp.ui.view("button")
view.stage()

return { 720, 76, function(root)
  view.action(root, { 20, 76 }, 340, "Play", function() end, phigrospp.ui.colours.white)
  view.action(root, { 380, 76 }, 340, "Cancel", function() end)
end }
