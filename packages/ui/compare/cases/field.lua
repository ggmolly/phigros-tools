local ui = phigrospp.ui

return { 720, 76, function(root, font)
  ui.field(root, "field", font, { 0, 38 }, { 720, 76 }, { hint = "Search a song", limit = 20 })
end }
