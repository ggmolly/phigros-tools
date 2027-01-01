progress(function()
  local done = now() % 5 / 5
  return done, ("Downloading, %d%%"):format(math.floor(done * 100))
end, { tab = "My mod" })
progress(function() return 0.25, { left = "song.zip", right = "10 / 40 MB" } end, { tab = "My mod" })

return { 1920, 320, function() visit("Setting", "My mod") end, x = 0, y = 575 }
