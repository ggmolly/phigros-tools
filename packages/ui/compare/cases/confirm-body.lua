local ui = phigrospp.ui

return { 1560, 700, function()
  ui.confirm({ title = "Sort", message = "Anything goes between the message and the buttons.", yes = "OK",
    body = function(root, font, width)
      ui.segments(root, "sort", font, { 0, 0 }, { width, 72 }, { value = "date", change = function() end,
        choices = { { label = "Date", value = "date" }, { label = "Score", value = "score" } } })
      return 90 + ui.slider(root, "levels", font, { 0, 90 }, width, { min = 1, max = 18, values = { 6, 13 },
        change = function() end }).height
    end })
end, x = 180, y = 190 }
