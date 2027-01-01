setting("Big notes", true, { tab = "My mod", hint = "Twice the size" })
setting("Louder hits", false, { tab = "My mod" })

return { 1920, 330, function() visit("Setting", "My mod") end, x = 0, y = 565 }
