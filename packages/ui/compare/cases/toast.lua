local ui = phigrospp.ui

return { 900, 420, function(root)
  while true do
    toast("Saved")
    toast("Update ready", { seconds = 10, icon = "star", tap = function() end })
    toast("ggmolly is online", { seconds = 10, avatar = "Introduction" })
    phigrospp.wait(function(back) ui.animate(root, { seconds = 11, draw = function() end, done = back }) end)
  end
end, x = 0, y = 0 }
