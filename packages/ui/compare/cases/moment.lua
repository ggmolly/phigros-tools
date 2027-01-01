local ui = phigrospp.ui

return { 1000, 760, function(root, font)
  ui.moment(root, "moment", font, { 20, 20 }, 960, { change = function() end })
end }
