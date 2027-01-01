visit("SongSelector")

local ui = phigrospp.ui

return { 900, 200, function()
  local play = CS.UnityEngine.Object.FindObjectOfType(CS.SongSelector).startButton
  ui.sideButton(play, 1, ui.icon("star"), function() end):SetActive(true)
  ui.sideButton(play, 2, ui.icon("eye"), function() end):SetActive(true)
end, x = 1020, y = 0 }
