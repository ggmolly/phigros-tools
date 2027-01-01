visit("SongSelector")

local ui = phigrospp.ui

return { 700, 200, function()
  local on = true
  ui.switch("Practice", function() return on end, function() on = not on end)
end, x = 700, y = 60 }
