local view = phigrospp.ui.view("back")

return { 400, 180, function()
  view.show("back")
  view.part("all", "", function(root) view.back(root, function() end) end)
end, x = 0, y = 900 }
