local ui = phigrospp.ui

return { 1300, 500, function(root, font)
  ui.table(root, "table", font, { 0, 0 }, { 1300, 500 }, { items = songs(), numbered = true, sort = { "Level", "down" }, columns = {
    { "Song", "name" }, { "Composer", "composer" }, { "Level", function(song) return song.charts.IN.constant end } } })
end, needs = "table" }
