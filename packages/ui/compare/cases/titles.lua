local view = phigrospp.ui.view("titles")

return { 1400, 180, function()
  local function draw(shown)
    view.part("titles", shown, function(root) view.titles(root, { "Rooms", "Friends", "Tournaments" }, shown, draw) end)
  end
  view.show("titles")
  draw("Rooms")
end, x = 0, y = 900 }
