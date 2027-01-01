return { 720, 72, function(root, font)
  phigrospp.ui.segments(root, "segments", font, { 0, 0 }, { 720, 72 }, {
    value = "date",
    choices = { { label = "Date", value = "date" }, { label = "Score", value = "score" }, { label = "Name", value = "name" } },
    change = function() end,
  })
end }
