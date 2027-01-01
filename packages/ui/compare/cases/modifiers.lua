return { 400, 80, function(root)
  phigrospp.modifiers.strip(root, 2 | 8 | 16384 | 2097152, { 20, 40 }, 64, { 0, 0.5 })
end }
