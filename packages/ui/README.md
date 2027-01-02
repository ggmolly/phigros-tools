<div align="center">

# Judgeline

**React components in the look of Phigros, made for [phigros.tools](https://phigros.tools).**

[![ui.phigros.tools](https://img.shields.io/website?url=https%3A%2F%2Fui.phigros.tools&label=ui.phigros.tools)](https://ui.phigros.tools)
[![Discord](https://img.shields.io/discord/1571608099385770104?label=Discord&logo=discord&logoColor=white&color=5865f2)](https://discord.gg/SY377cGuAn)
[![License](https://img.shields.io/github/license/ggmolly/phigros-tools)](https://github.com/ggmolly/phigros-tools/blob/main/LICENSE)

[Components](https://ui.phigros.tools) · [phigros.tools](https://phigros.tools) · [Phigros++](https://github.com/ggmolly/PhigrosPlusPlus) · [Discord](https://discord.gg/SY377cGuAn)

</div>

## What it has

- **Small parts** to put together, which take every prop of the element they render.
- **Accessibility** from the browser's own elements: keyboard, screen readers, right to left, reduced motion.
- **Tailwind 4** classes that replace any default.
- **No text of its own**: what a screen reader needs is a prop, in your language.
- **A sandbox for each component** on [ui.phigros.tools](https://ui.phigros.tools), and its docs as [Markdown](https://ui.phigros.tools/llms.txt) for language models.

## Use

It needs React 19, Tailwind 4 and the Saira font. The styles are imported after Tailwind's:

```css
@import "tailwindcss";
@import "judgeline/style.css";
```

```tsx
import { Button, Field, FieldError, FieldLabel, Input, Toaster, toast } from "judgeline";

<Field>
  <FieldLabel>Name</FieldLabel>
  <Input required />
  {error && <FieldError>{error}</FieldError>}
</Field>
<Button onClick={() => toast("Saved")}>Save</Button>
<Toaster />
```

- `toast` works from anywhere in the browser, with one `Toaster` in the app and no provider.
- `plate` puts a slanted plate behind something, and `plate-in`, `plate-gold` or `plate-[#d62f85]` is its color.
- `picked-in` or `picked-[#d62f85]` is the color of a `Choice`, a `Segment`, a `Tab` or a `ToggleButton` once picked, which is
  white otherwise.
- `slanted` leans a box and `upright` straightens what it holds. `List`, `Table` and `Settings` lean as a whole, and Firefox
  places a `Menu`, a `Tooltip` or an `OverlayPanel` in them a little aside of its button.

## Development

From this folder, after `bun install`:

| Command | What it does |
|---|---|
| `bun run gallery` | the components and their examples, on http://localhost:5181 |
| `bun run compare` | each component beside the one of Phigros++, on http://localhost:5180 |
| `bun run build` | `dist/`, what the package ships |
| `bun run gallery:deploy` | builds the gallery and sends it to ui.phigros.tools |

## Layout

- `src/`: the components, and their tokens in `style.css`. Defaults are `base:` classes, so a `className` wins over them.
- `gallery/examples/`: a file per component. Its first function is the sandbox, and only React, the kit and
  `gallery/data.ts` can be used in its examples.
- `compare/cases/`: a `.lua` drawing a component with Phigros++'s own code, read from `mod/` beside this repository or from
  `MOD`, and a `.tsx` of the same name drawing the kit's.
- `compare/unity.lua`, `compare/game.lua`: what stands in for Unity and the game. `compare/prefabs.py` makes `prefabs.lua`
  from the game's APK.

## License

Released under the [AGPL-3.0](https://github.com/ggmolly/phigros-tools/blob/main/LICENSE).
Judgeline is part of an unofficial fan project, not affiliated with Pigeon Games.
