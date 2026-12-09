# phigros.tools

![phigros.tools, a save analyzer, chart player and leaderboard for Phigros](docs/banner.webp)

Analyze the Phigros save [Phigros++](../mod) uploads (ranking score, Best charts, records, progress), and browse every chart's difficulty constant.

![Overview](docs/screenshots/02-overview.png)

## Features

### Sign in

Sign in from [Phigros++](../mod) to open the save it uploads: the game shows a code to type here (or opens the site
already signed in), or type the profile's 16-word recovery phrase. The browser makes its own key for the profile,
listed in **Devices** with every phone signed in, each removable. **Friends** lists the profile's friends as the
game does, with who is online and what they play, and adds, accepts or removes them; another player's page offers the
same. The browser only keeps its key (IndexedDB), the save is the one on the server.

Signed out, the home page is Phigros++'s: a menu laid out like the game's own, with Phigros++ and the way to get it and
the chart list, then what Phigros++ adds, each with its release note.

A save that only lives in the game has no way out without root, so **Bring Your Save Over** (`/start`) asks where it
is and says what works there. Without root the save is rebuilt by hand (`/rebuild`): the scores as the game shows them
with the RKS they make, the profile, and what was unlocked, never Data. The browser then makes the profile and its 16
words, and Phigros++ loads the save once signed in to it. Typed scores are **Declared**: listed on the player's page
and counted nowhere until a play from the game matches or beats them.

![The home page: Phigros++, the chart list and what Phigros++ adds](docs/screenshots/01-start.png)

### Overview

Your RKS, played / Full Combo / All Perfect counts per difficulty, Challenge Mode rank, Data and self-intro, and your Best 27 + 3 Phi slots. Pick a chart and drag its target accuracy to see how it would move your ranking score; **Next Target** lists the charts closest to raising it.

![Best chart detail with the accuracy simulator and next targets](docs/screenshots/03-simulator.png)

The background fog takes on the colours of the selected song's cover.

![Overview tinted with the selected song's colours](docs/screenshots/07-song-colours.png)

### Records

Every chart you've played, searchable, filterable by difficulty and clear status (not FC, FC but not φ, φ), and sortable, including by how much an All Perfect would raise your RKS.

![Chart records table filtered to IN](docs/screenshots/04-records.png)

### Charts

The full chart list with difficulty constants, filterable by title, artist, illustrator, chapter and difficulty. No save needed.

![Chart list filtered by artist](docs/screenshots/10-charts-artist-filter.png)

Each song has its own page with your records on it when a save is loaded, charters, per-difficulty chart stats (note counts, density, BPM, scroll speed, judge lines…) and related songs.

<img src="docs/screenshots/11-chart-page.png" alt="Song page with chart stats" width="600">

### Play a chart

Watch any chart play out right in the browser from its **Preview** link, no save needed: adjustable speed and hitsound volume, and an optional local audio file to sync against. Share a link to a specific moment and it opens right there.

![A dense IN chart mid-playback, with judge lines, combo and score](docs/screenshots/12-play.png)

### Chart editor

**Editor** (`/editor`) makes charts in the browser. A project is one level of one song, kept in this browser's
IndexedDB with its audio (8 MB at most, never re-encoded) and cover, and saved a second after each change: the server
never sees it. New starts an empty chart, Open a File imports a `.phc`, an official JSON chart or a song zip.

The editor (`/editor/<id>`) draws the chart as the player does on the left, the active line's lane on the right and
the whole song's waveform under them, with the transport (rate, beat divisor, undo, metronome, hit sounds, test play,
export to `.phc` or to the song's `.zip`, pairing). Space plays, the wheel and the arrows move one snap of the divisor,
Page Up and Down one bar, `[` and `]` change the divisor, Tab picks the next line, Escape takes back the gesture under
way. **Timing** edits the tempo points (a change keeps the notes on their beats or at their time in seconds), taps a
BPM with `T` and sets the offset, **Song** sets the credits, the audio, the cover and the difficulty (with an estimate
from the notes, `src/editor/difficulty.ts`), **Check** lists what the game or the publishing script would refuse, and
`P` test plays from the playhead, as the game would, until Escape (back where it began) or Enter (here).

Next to the lane, a column per event track (x, y, rotate, alpha, speed) draws the active line's events as bars with
their curve: drag on empty space to make one, drag one to move it or an edge to resize it, Shift adds to the selection,
middle click or Shift and right click deletes, Alt skips the snap. Selecting notes or events opens the **Selection**
tab, which edits them (type, side, x, speed, hold; times, values and ease). On the stage, the active line has a handle
at its position and one on the line to turn it, which set its x, y and rotate at the playhead (not inside an event).

A browser signed in to a Phigros++ profile pairs with the game's editor like a Bluetooth device: each editor window
of the profile shows a letter, the game lists them (device, address, country, whether it's on the game's network),
and the window the player picks asks for the 4-digit PIN the game shows. Paired, both ends edit the same project at
once and play, pause, seek and change the rate together; the sound comes out where play was pressed (**Hear It Here**
moves it), and the song's file (8 MB at most) goes to the end that lacks it. When both ends hold changes the other
never got, the window asks which project or version to keep, and the other is saved as a separate project. Nothing is
stored on the server: `server/editor.ts` relays between the two ends of a profile (the protocol is in the
wiki's Editor.md), `src/editor-link.ts` is the browser's end and `src/editor-pair.ts` what both share. In development,
`/editor/<id>?as=game` seats a window as the game, to pair two windows.

The document, its operations, `bake` (to the official format) and `import` are in `src/editor/`, without React or the
DOM, so the game's editor can port them. The screen is `src/components/editor/` (`context.ts` holds what its parts
share, `index.tsx` the open project, the link's `Host` and the transport), its stylesheet `src/styles/editor.css` and
its text `src/editor/messages/`, all loaded by the editor's pages only.

### Leaderboard

Players who sync from the game with [Phigros++](../mod) are ranked by RKS, and every chart has its own ranking, counting
all plays or verified replays only. A player's page is their profile: global rank, play count and time, notes hit,
accuracy, RKS history, top plays (with what each adds to their RKS), the ranks their new bests took, and recent plays,
with a **Watch** link on each verified one: the chart plays back with their fingers and their real judgements, score and
combo.

Records the game declares are marked **Imported**. An uploaded replay counts once the worker has judged it with a port
of the game's judgement (`src/judge.ts`) and its touches give the result the game recorded: it's then **Verified**, and
replaces an imported record of the same score, so a player can prove their records by playing them again. A replay that
gives another result doesn't count.

A song played with Phigros++'s modifiers (Easy, Hard Rock, Half Time, Nightcore, Hidden, Flashlight, Sudden Death,
Perfect, Random) is no record of the game's, so its replay only counts on the chart's **Modifiers** ranking: a row for
a player's best with each set of modifiers, by the total they give the score (up to 1,409,444). `src/modifiers.ts` holds their rules, the same as the game's:
the worker judges such a replay with them, and the player shows it at its speed, with its drums, shuffled notes and
hidden ones.

The leaderboard's Charts panel switches to **Fan charts**: the community charts of PhiZone and Phira that Phigros++
players played, each with a ranking of its verified plays without modifiers. Such a replay names its site, the chart
there and the SHA-512 of its file. The worker downloads that file from its site the first time (`server/fancharts.ts`,
a few hosts only, sizes capped), checks the hash, converts it like the game does (`src/fan/`) and judges the replay
against it. Charts with the same notes share a ranking. The site keeps a chart's text, a link to it and, in
`data/fancharts/`, the converted chart with what the player shows a replay of it with: its song encoded again as Opus,
its picture and the images its lines show, each made by ffmpeg and served under `/fan/`. Lists show covers from their
own site. Fan plays live in tables of their own (`fan_charts`, `fan_replays`, `fan_bests`) and never touch an RKS or
a profile's stats: a profile lists them in its recent plays and activity, with their charter and site, and an admin
can hide a chart's ranking. Rooms, friends and challenges name a fan chart by its song id, the SHA-512 of its file and its
title: the server passes them on, keeps a challenge on a fan replay (`challenges.fan`) and tells the bests a play
passed on a ranking. A room's page shows a fan match's scores only, and such matches aren't kept.

Links to a player or a replay show a preview on Discord and other apps, coloured like the song's cover: the player's
card (their RKS, counts and best charts), or the replay's (score, rank, accuracy and judgements), both drawn by
`server/card.tsx`.

### Rooms

[Phigros++](../mod) plays multiplayer rooms through the site: everyone in a room plays the chart its host picks at the
same time, over one WebSocket per game (`server/rooms.ts`, protocol in the wiki's Rooms.md). **Rooms** lists the open
ones live, and a room's page shows its players (the host wears a crown), the chart they're on and everyone's score
while a match is played, with a link that opens the game in the room (`phigrospp://room/<id>`). Under it, the room's
recap: the standings over its matches, then every match with its players ranked. The recap stays once the room is
closed.

A room with a password shows its name and how many players are in it, nothing else: its matches aren't kept. Chat
only goes from the game to the games of the same room, the site never sees it.

Links to a room show a preview drawn by `server/card.tsx` like the others: the room's name over the ranking of its
latest match, on that chart's cover.

### Roadmap

**Roadmap** (`/roadmap`, linked in the footer) lists what players asked for and the bugs they reported, each with
where it stands. An idea is a thread of the Discord server's suggestions or bug-reports forum and its stage is the
thread's tag (New, WIP, Beta, Stable, Abandoned; New, WIP, Fixed for bugs): the Discord bot tells the site every
thread as it is with the replies under it, and puts a card under it that links to its page (`bot/roadmap.ts`,
`server/roadmap.ts`). Ideas are picked like songs, the one read beside the list, with the stages it went through,
their dates. Who posted it, the link to its thread and the thread's replies are only given to admins
(`/api/admin/idea`), never by the public API. A message edited on Discord is edited on the site, and one deleted there is
erased from the site's database: each change tells the whole thread again, so nothing Discord lost stays.

A signed-in player upvotes suggestions, which sorts them, and posts a suggestion or a bug from the site: the bot
opens the thread, signed with the profile's name and a link to its page. An admin moves an idea's stage from its
page, which sets the thread's tag, and deletes a thread or a reply from there, which the bot deletes on Discord.
Reactions and attached files aren't read, and bugs aren't upvoted. An idea's own page
(`/roadmap/<thread id>`) is what players wrote, so it's kept out of search engines; the two lists are indexed.

### Phigros++ for iPhone and iPad

**Phigros++** (`/phigrospp`) says how to install [Phigros++](../mod), and on iOS it patches the game into it: the
player chooses their decrypted IPA and the browser makes `Phigros++.ipa` from it without uploading anything. The
patcher is `src/ipa.ts`, the mod's `scripts/ipa.ts` copied as it is (copy it again when it changes there). It patches
with the latest release's `phigrospp.ios`, which the worker keeps in `data/ios/` (`server/ios.ts`) and the page only
uses once the release key's signature on it is checked (`src/release.ts`). The page shows what the patcher finds as it
goes: the game's version, the layout of its code, where it registers its methods, each one prepared for hooks and a
log.

Screenshots use a fictional demo save; regenerate them with `scripts/screenshots.ts` (see its header).

## Develop

```sh
bun install
bun run db   # PostgreSQL 18 in Docker, kept in data/pg
bun run dev
```

For replays to be judged, `bun run queue` (RabbitMQ in Docker) and `bun run worker` beside it. `bun run seed [players]`
adds 300 made-up players (or as many as asked) with records, plays and replays a bot played, a quarter of them claiming
a better result than their touches give: the worker verifies the others and leaves those unverified. It also makes
ggmolly, a save with every chart φ and everything unlocked, and prints the recovery phrase that signs in to it.
`FAN=<site>:<id>:<sha512>,...` has a third of them play those fan charts too.

The tables are declared in `server/schema.ts` (Drizzle). After changing them, `bun run generate` writes the change to
`drizzle/` as SQL, which the server and the worker apply when they start.

Production: `bun run build && bun run start`, with the replay worker beside it: `bun .output/worker.mjs`. They share
`data/`, a PostgreSQL database (`DATABASE_URL`, `postgres://phigros@localhost/phigros` by default) and a RabbitMQ
queue (`AMQP_URL`, `amqp://localhost` by default), and the game's data in `GAME_DIR` (`./data/game`, see Data). With
`DRAGONFLY_URL` naming a [Dragonfly](https://www.dragonflydb.io/), the server hands its rooms, who is online among
friends and the editor's pairs to the next one when it stops (`server/handover.ts`).

Both write one JSON line per event to stdout (`server/log.ts`): each request with its route, status and duration, what
happens in rooms and between friends, the editor's pairs (windows opened, PINs asked and typed, pairs ended, ends
slowed down), the replays judged, and the errors pages report. A line names a signed-in
player by their public id at most, never an address, a request's body, a key, a password, a room's name or a chat line. With
`LOGS_URL` naming a [VictoriaLogs](https://docs.victoriametrics.com/victorialogs/), the lines are kept there, 365 days
on phigros.tools.

## Release notes

`/releases` shows what each release of Phigros++ and each update of the site brought. A note is `releases/<slug>.md`
(the slug in `a-z`, `0-9` and `-`) with what it shows beside it in `releases/<slug>/`: small images, or a short video
or GIF. It starts with its date and, for a release of Phigros++, that version, then its title:

```md
---
date: 2026-11-23
phigrospp: 0.3.0
---
# Its title

How it starts, which the feed, link previews and Discord show.

![](cover.svg)

## A section

![](a-screenshot.webp)
```

It's read like a mod's README (`server/readme.ts`): headings, paragraphs, lists, quotes, code and media. Its first
image is what the feed, link previews and Discord show, so it's an illustration and not a screenshot: an SVG whose
images name files of the game by their path here (`data/game/covers/...`, `data/game/avatars/...`,
`public/player/...`) and whose text is drawn in the game's lettering.
`bun scripts/build-releases.ts` builds every note into `src/releases.json` and `public/releases/`. A note written ahead
for a release of Phigros++ only shows once that release is out. The worker then has the Discord bot post the newest note Discord
hasn't seen, once: what it posted is kept in `data/releases/`, so a deploy without a new note posts nothing.

## Discord bot

`bot/` is the site's Discord bot ([discord.js](https://discord.js.org)), a process of its own: `bun run bot`, built
into `.output/bot/`. It shows the players with an RKS, the notes hit and the hours played as the names of three
channels or categories, answers `/player`, `/chart` and `/rooms` with the pages' own cards, and posts the new top 10
places, the release notes and the players who just registered (unless unlisted). It also keeps the roadmap the same as
its two forums (see Roadmap): when it starts it tells the site every thread and which ones are gone, then follows
their messages, tags and deletions.

It reads no database and no file of the site's. It asks the site (`POST /api/bot/<what>`, `server/bot.ts`) with
requests signed like the game's, by a key the site knows as `bot_key`, and the site seals each answer with its own key
(`site_secret`). The site tells it what to post and what moved the totals through RabbitMQ (`server/tell.ts`), sealed
the same way: the bot acts on nothing the site didn't sign, and the site answers no one but the bot. What they say to
each other is typed once, in `src/bot.ts`. The totals are read when the bot starts (it restarts when the broker is
lost, the only way it misses a count) and moved by what the site counts: each count renames the channels, no sooner
than 6 minutes after the last time, as Discord lets a channel be renamed twice in 10 minutes.

To set it up: `bun bot/keys.ts` twice, for the site's pair and the bot's. The site's secret and the bot's public key go
in `data/config.toml` (`config.example.toml`), the other halves in the bot's environment with its token and the ids of
its server and channels (`bot.example.env`, read from `data/bot.env` by `bun run bot`). On Discord the bot needs the
Message Content intent (it reads the roadmap's forums), Manage Channels on what it renames, Send Messages, Embed Links,
Attach Files and Mention Everyone where it posts, and in the two forums Send Messages, Send Messages in Threads,
Manage Threads (it sets the tags only moderators may, and deletes threads) and Manage Messages (it deletes replies). In production it's a container that mounts `.output/bot/` alone and is given `SITE_URL` (the app inside the
stack), `AMQP_URL` and `LOGS_URL`.

## Data

Songs, constants, charters, chapters, covers, music, charts and avatars all come from the game's APK and aren't in
this repository: they live in `data/game/` (`server/game.ts`), so a game update reaches the site without a deploy. An
updater made from the APK on Google Play keeps it on the latest build; the server and the worker watch `data/` and load
each version it publishes a second after it lands, and the browser gets what it needs of it from `/game.json`
(`src/client.tsx`).

The Phigros++ custom chapters (`scripts/publish-charts.ts`, in `data/chapters/` with the covers, link preview cards,
accents and chart stats `scripts/chapter-site.ts` makes the way the game's are made) join that data as they're
published: the chart list shows their songs tagged Custom, each with a page like the game's songs (credits, chart
stats, the player, link previews) but no records or leaderboards, and they never count in RKS.

## Credits

Saira, Noto Sans SC, Noto Sans KR and Noto Sans Armenian fonts under the OFL, DejaVu Sans under its own license, see `LICENSES/`. The cards use subsets of all five.

Unofficial third-party tool · Not affiliated with Pigeon Games.
