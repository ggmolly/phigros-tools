visit("SongSelector")

local list = songs()

return { 1920, 1080, function()
  local page = phigrospp.ui.page()
  for _, part in ipairs({ "topbar", "shadows", "background", "cover" }) do page:part(part) end
  page:back()
  page:play(function() toast("Play") end)
  page:list({
    count = #list,
    row = function(row, i)
      row.songName.text, row.difficulty.text = list[i].name, phigrospp.level(list[i].charts.IN.constant)
      row.ratingDisplayController:SetRating(i)
    end,
    selected = function(row, i)
      row.songName.text, row.artist.text = list[i].name, list[i].composer
      row.level.text, row.levelText.text = phigrospp.level(list[i].charts.IN.constant), "IN"
    end,
    select = function() end,
  })
end, x = 0, y = 0 }
