local ui = phigrospp.ui

return { 1400, 1080, function(root, font)
  local function spans(text) return { { text = text } } end
  local add = ui.document(ui.list(root, "document", { 0, 0 }, { 1400, 1080 }, 1060), font, 0, "")
  add({
    { kind = "heading", level = 2, spans = spans("Timing bar"), note = "1.4.0" },
    { kind = "text", spans = { { text = "Shows how " }, { text = "early", bold = true }, { text = " or " }, { text = "late", italic = true },
      { text = " each note was hit, with " }, { text = "toast", code = true }, { text = " and " },
      { text = "a link", link = "https://docs.phigros.tools" }, { text = "." } } },
    { kind = "heading", level = 3, spans = spans("Settings") },
    { kind = "item", mark = "•", depth = 0, spans = spans("Its size") },
    { kind = "item", mark = "•", depth = 1, spans = spans("From 0.5 to 2") },
    { kind = "quote", spans = spans("It hides while the song is paused.") },
    { kind = "code", text = 'local size = setting("Size", 1.0, { 0.5, 2 })' },
    { kind = "table", rows = { { spans("Judgment"), spans("Window") }, { spans("Perfect"), spans("80 ms") }, { spans("Good"), spans("160 ms") } } },
    { kind = "rule" },
  })
end }
