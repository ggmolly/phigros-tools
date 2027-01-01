local ui = phigrospp.ui

return { 720, 400, function(root)
  while true do
    ui.sparks(root, { 360, 200 }, { count = 16, reach = 180 })
    phigrospp.wait(function(back) ui.animate(root, { seconds = 1, draw = function() end, done = back }) end)
  end
end }
