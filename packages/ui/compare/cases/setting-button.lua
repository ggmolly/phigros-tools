button("Say hello", function() toast("Hello") end, { tab = "My mod" })
button("Forget my records", function() end, { tab = "My mod", danger = true })

return { 1920, 320, function() visit("Setting", "My mod") end, x = 0, y = 575 }
