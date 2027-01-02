<div align="center">

<img src="https://phigros.tools/readme/banner.webp" alt="phigros.tools" width="100%">

**The website of [Phigros++](https://github.com/ggmolly/PhigrosPlusPlus): profiles, leaderboards, replays, charts and rooms.**

[![Phigros++ release](https://img.shields.io/github/v/release/ggmolly/PhigrosPlusPlus?label=Phigros%2B%2B&color=8e6ff7)](https://github.com/ggmolly/PhigrosPlusPlus/releases/latest)
[![phigros.tools](https://img.shields.io/website?url=https%3A%2F%2Fphigros.tools&label=phigros.tools)](https://phigros.tools)
[![Discord](https://img.shields.io/discord/1571608099385770104?label=Discord&logo=discord&logoColor=white&color=5865f2)](https://discord.gg/SY377cGuAn)
[![License](https://img.shields.io/github/license/ggmolly/phigros-tools)](LICENSE)

[Website](https://phigros.tools) · [Docs](https://docs.phigros.tools) · [Phigros++](https://github.com/ggmolly/PhigrosPlusPlus) · [Discord](https://discord.gg/SY377cGuAn)

</div>

<table>
  <tr>
    <td><img src="https://phigros.tools/readme/overview.webp" alt="A profile's overview: RKS, Best 27 + 3 and the accuracy simulator"></td>
    <td><img src="https://phigros.tools/readme/player.webp" alt="A player's page on the leaderboard"></td>
  </tr>
  <tr>
    <td><img src="https://phigros.tools/readme/play.webp" alt="A chart playing in the browser"></td>
    <td><img src="https://phigros.tools/readme/editor.webp" alt="The chart editor"></td>
  </tr>
</table>

## Features

- **[Profiles](https://phigros.tools)** show the save Phigros++ syncs: RKS, the Best 27 + 3 with an accuracy simulator, every record.
- **[Leaderboards](https://phigros.tools/leaderboard)** rank players by RKS and every chart by its plays, with replays judged again on the server.
- **Replays** play back in the browser with the player's fingers and their real judgments.
- **[Charts](https://phigros.tools/charts)** lists every chart with its constant and stats, each playable in the browser.
- **[Fan charts](https://phigros.tools/leaderboard?fan=true)** from PhiZone and Phira get leaderboards of their own.
- **[Rooms](https://phigros.tools/rooms)** shows the multiplayer rooms of Phigros++ live, with every match played.
- **[Chart editor](https://phigros.tools/editor)** makes charts in the browser and pairs with the game's editor to edit together.
- **[Mods](https://phigros.tools/mods)** lists the mods anyone can install from inside the game.
- **[Roadmap](https://phigros.tools/roadmap)** follows the suggestions and bug reports of the Discord server.
- **[Phigros++ for iOS](https://phigros.tools/phigrospp?device=ios)** patches a decrypted IPA in the browser, without uploading it, and sends jailbroken devices to [their installer](https://apt.phigros.tools).

## Quick start

You need [Bun](https://bun.sh), [Zig](https://ziglang.org) 0.17 and Docker.

```sh
bun install
bun run db       # PostgreSQL in Docker, kept in data/pg
bun run queue    # RabbitMQ in Docker
bun run dev      # the site, on http://localhost:5173
bun run art      # draws the cards: link previews and the Discord bot's images
bun run worker   # judges uploaded replays
bun run seed     # made-up players with records and replays
```

Admins give roles from the Tools tab of `/admin`. The first one is made in the database, by the id in their profile's
link: `update players set roles = '{admin}' where id = '0123456789ab'`.

The game's files and pictures of it aren't in this repository: its data goes in `data/game/`, its note skins and hit
sounds in `public/player/`, the release notes' screenshots in `releases/<slug>/`. Check your changes with
`bun run lint` and `bun run build`.

## Credits

Released under the [AGPL-3.0](LICENSE). The Saira, Noto Sans, DejaVu Sans and JetBrains Mono fonts keep their own licenses, in
[`LICENSES/`](LICENSES).

phigros.tools is an unofficial fan project, not affiliated with Pigeon Games.
