setting("Offset", 0, { -100, 100, step = 5, unit = "ms", hint = "*Shown under it", tab = "My mod" })

return { 1920, 320, function() visit("Setting", "My mod") end, x = 0, y = 575 }
