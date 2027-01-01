visit("SongSelector")

local ui = phigrospp.ui

return { 1100, 140, function()
  ui.barButton("star", "Favorites", function() end)
end, x = 0, y = 940 }
