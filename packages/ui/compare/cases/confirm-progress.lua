local ui = phigrospp.ui

return { 1560, 700, function()
  ui.confirm({ title = "Updating", message = "", yes = false, no = "Cancel", progress = function()
    local done = now() % 5 / 5
    return done, ("Downloading, %d%%"):format(math.floor(done * 100))
  end })
end, x = 180, y = 190 }
