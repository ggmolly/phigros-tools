visit("SongSelector")

local ui = phigrospp.ui

return { 800, 200, function()
  local play = CS.UnityEngine.Object.FindObjectOfType(CS.SongSelector).startButton
  ui.clone(play, { -470, 0 }, function() toast("Mine") end)
end, x = 1120, y = 0 }
