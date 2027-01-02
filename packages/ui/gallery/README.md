# Working on Judgeline

From `packages/ui/`, after `bun install`:

| Command | What it does |
|---|---|
| `bun run gallery` | the components and their examples, on http://localhost:5181 |
| `bun run build` | `dist/`, what the package ships |
| `gallery/deploy.sh` | builds the gallery and sends it to ui.phigros.tools |

- `src/`: the components, and their tokens in `style.css`. Defaults are `base:` classes, so a `className` wins over them.
- `gallery/examples/`: a file per component. Its first function is the sandbox, and only React, the kit and
  `gallery/data.ts` can be used in its examples.
