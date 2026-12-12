---
date: 2026-12-12
phigrospp: 1.5.0
---
# Phira's charts come to Phigros with every shader, video and effect

Phigros++ 1.5.0 lists [Phira](https://phira.moe)'s charts next to PhiZone's and plays them the way Phira does, with
their shaders, videos, GIFs and drawn lines. Every fan chart gets a leaderboard on phigros.tools, can be played in
rooms, watched, sent as a challenge and starred, and three new chapters bring back the game's removed, April Fools and
pre-rework charts. Under it all, the native side of Phigros++ was rewritten and shares its code with phigros.tools.

![](cover.svg)

## Fan charts: PhiZone and Phira

- The PhiZone chapter is now **Fan charts**, still after Legacy and shown before anything is downloaded. Tapping it,
  or the search button on the chapter screen and in its song list, opens the browser.
- Each row shows the song, the charter, the level and the site it's from, newest first.
- **Source** in the filters picks **Both**, **PhiZone** or **Phira**. With Both, the two sites are asked at the same
  time and their charts merged in the order of the sort. A chart both sites have (the same title, charter and level)
  shows once, as PhiZone's. A site that can't be reached is said in a toast, and the other one still lists.
- **Division** picks one of Phira's: **Regular**, **Troll**, **Plain** or **Visual**. Any but Regular lists Phira
  alone.
- Phira's rows are the ones its own app lists first: reviewed charts rated at least 0.3 of 1, and its ranked ones
  with **Ranked only**. Phira can't be asked for a level or a difficulty, so those two filters are applied on your
  device a few pages at a time. **Most played** and **Most liked** sort PhiZone alone, Phira counts neither.
- **Offset**, a new switch after Mirror in the Fan charts song list, sets the selected chart's offset in
  milliseconds, since fan charts aren't always timed as carefully as the game's own. It adds to the game's Chart
  Offset, reads "Offset (12 ms)" and is lit while it isn't 0, and stays through an update of the chart. Replays are
  judged on the chart's own time, so it changes nothing to a leaderboard.
- Phira's covers are WebP: they show on iPhone and iPad too.
- A Phira chart is a `.pez`: only its chart, song, illustration and the files the chart names are unpacked, into
  `phigros++/phira/<id>/`. Nothing of a download goes through phigros.tools.

## Phira's charts as Phira shows them

Charts made for Phira say a lot more than the game's own format. 1.5.0 plays almost all of it:

- **Shader effects**: Phira's ten presets (chromatic, circle blur, fisheye, glitch, grayscale, noise, pixel, radial
  blur, shockwave and vignette) and a chart's own GLSL shaders are drawn over each frame, as Phira draws them. Those
  Phira keeps under the HUD cover the play area only. On iPhone and iPad they're drawn with Metal, each shader
  translated as the level starts. A shader your phone can't compile is left out.
- **Chart effects**, a new switch in the Phigros++ tab of the settings (on by default), turns the shaders off.
- **Videos** play behind the lines, and the chart's own **dim** and **play area** apply (black bars on a wider
  screen).
- **Lines** can be drawn as an image, a GIF, a text, a colour or a size, and a line can carry a **part of the
  screen** (the score, the combo, the pause button...), which starts where the game put it and moves with the last
  line naming it, as in Phira. Scaled lines are as long as Phira draws them and as thick as the game's.
- **Phira's brush** (`paintEvents`) is drawn: a trail of discs left where the line goes.
- **Notes** take their own tint, hit sound, alpha, size, visible time, offset and judge area. **Fake notes** are drawn
  and count for nothing: not in the score, the combo or a replay.
- A line's notes hide while its alpha is below 0, or are drawn under it (`isCover` 0), and the controls by distance
  (`posControl`, `alphaControl`, `sizeControl`, `yControl`) and `inclineEvents` move them as in Phira.
- Notes sit where Phira places them: a line's first event runs back in time, notes are placed on the game's float
  speed sums, 2.x charts keep their own speed event floors, and lines are drawn by their z then their order in the
  file.
- A chart whose `extra.json` can't be read, or names a shader Phira doesn't have, is refused, as Phira refuses it.
- Still left out: a play area wider than 16:9, and Phira's `unlockVideo`.
- The HUD's accuracy, grade and judgement counts follow the score and combo when a chart moves them.

The conversion holds the game for up to a few seconds on the largest charts, so the download says "Converting the
chart" first.

A chart converted by an older Phigros++ shows **Update** in the browser, since this one draws more of it. Tapping
**Play** on one asks "This chart was converted by an older Phigros++ and may show wrong. Update it?", with **Update**
and **Play anyway**, and so do a room, a friend's play or a challenge about to play it. Charts downloaded before this
release need it anyway: updating gives them the file's fingerprint their leaderboard needs.

## A leaderboard for every fan chart

- Every PhiZone and Phira chart has a leaderboard on phigros.tools: [Leaderboard](/leaderboard), **Charts** on **Fan
  charts**. In the game, the clock next to Play lists the other players' plays with your own replays, and watches them
  like any replay.
- With **Sync** and **Upload replays** on, a play without modifiers that none of your replays of the same chart file
  beats is sent. phigros.tools downloads the chart from its site, checks it's the very file you played, converts it
  and plays your replay back with the game's own judge: only a play it finds the same counts.
- Charts that play the same (the same notes at the same times, fakes aside) share one leaderboard, whichever site or
  version they come from. A chart its site changed or removed since can't be checked, and its plays don't count.
- Fan plays show on your profile's recent plays and activity, with a **Fan** plate before the level and the charter
  and site under the title. They never count in your RKS or your stats.
- Replays of fan charts open in phigros.tools' player, which draws their fake notes, note looks, drawn lines,
  effects, videos, GIFs, tints, hit sounds and brush too. phigros.tools keeps the converted chart, the song, the
  picture and the line images for that, unless the song couldn't be had from its site.
- When someone beats your best on a fan chart, you hear it in a toast, as for the game's charts.

## Fan charts with friends and in rooms

- Fan charts can be queued in [Rooms](/rooms), show to your friends while you play them and can be watched, sent as
  challenges and starred as favourites, like the game's own charts.
- A fan chart is named by its exact file. A game that doesn't have it offers to download it from its site first, or
  says the site doesn't have that chart any more or can't be reached: two players only ever play, watch or challenge
  each other on the same file.
- A fan chart has one level in a room: a player without its file is marked **No chart**, and tapping the level offers
  the download.
- A challenge on a fan chart takes a play without modifiers, the only ones phigros.tools ranks.
- A room's page on phigros.tools shows the scores of a fan chart's match without its plays.

## Three new chapters

Three chapters of the game's own charts, signed by phigros.tools, now come after Single:

- **April Fools**: the 15 April Fools charts, from Christmas and HAZARD to Rubbish Sorting, Wavetapper and もぺもぺ,
  each an SP.
- **Removed**: Anomaly, Destination and テリトリーバトル, charts the game took out.
- **Nostalgia**: 38 songs, from Glaciaxion to Chronostasis, with the charts they had before the game reworked them.

They play like the game's chapters, stay out of your save and RKS, and their charts rank on their songs' pages on
phigros.tools. Their songs are on the site's [chart list](/charts), badged **Fools**, **Removed** or **Nostalgia**,
each with a page like the game's songs: the credits, chart stats and the player.

- A chapter's files download once, again only when one is fixed on phigros.tools, and the line images its charts
  show download with them.
- Scrolling a big chapter no longer freezes the song list, the cover stays until the next one is ready, and the
  loading screen ends while covers still download.
- A song's level names show on the slider right away.

## Replays

- A replay recorded on a wider screen than yours is zoomed out until its whole stage fits, drawn only in the band
  that screen showed, with the rest dimmed.
- A play that lagged plays back smoothly: the frames it dropped are drawn.
- Replays play with their recorded **Mirror**, the countdown after a pause is no longer judged, and skipping through
  one stays exact.
- A replay going past the game's 20 fingers goes on, as the game does, instead of stopping.
- A play that ties your best's score now takes its place when its timing is more accurate, on phigros.tools too,
  where ties on a leaderboard are broken by timing accuracy.
- A replay names the mods that dressed the game (skins and hit sounds) with their version, and its page on
  phigros.tools shows them under **Skin**.
- Replays play fast without running out of memory.

## Rooms

- A room's scores rank by the RKS curve over each score on its chart's constant, times its modifiers' multiplier: a
  harder chart played well comes first, the same chart ranks by score. Plays under 70% come last, and fan charts,
  which have no constant, compare scores.
- Charts can be added to a room from chapter 9's maps, where a toast says it was added.
- A room refuses the empty AT slots the game lists for many songs (Crave Wave's is one) and the songs of custom
  chapters, and says why.
- Rooms, friends' presence and editor pairs now survive a restart of phigros.tools: games reconnect to their seats and
  matches go on.
- Leaving a room no longer errors while its menu closes, and messages sent after its connection hung up are dropped.

## Song list, HUD and restarts

- The Modifiers dialog says under its tiles what the last modifier picked does, "Tap a modifier to see what it does"
  before any.
- The song list's switches start a line under Mirror instead of running into the buttons left of Play.
- The **SKIP button** setting is now on by default.
- Holding the pause button to restart is refused while a note is being hit near that finger, so a slide or a tap
  near the button no longer restarts the song.
- The hit error bar follows the judge windows when they change during a song.
- Finger diamonds are sized by the screen's height, the same on every screen shape.
- Play is ignored while the song list scrolls to Random's pick, and the replays page stays shut once the song list's
  song starts.
- Notes resting on a line stay put in long charts, a speed event's scroll starts from its own speed, and the music is
  put back on the song's clock after a long first frame.

## A rewritten Phigros++

The native library is now written in Zig, and what the game and phigros.tools both compute (charts, replays, the
judge, modifiers' rules, fan chart conversion and the chart editor's projects) is [coo](https://github.com/ggmolly/coo),
one library built into the game and into the site. They can't disagree anymore, and it's much faster than the code it
replaced:

| | Before | Now |
|---|---|---|
| Opening a 2.2 MB editor project | 1025 ms | 61 ms |
| The editor's part of starting the game | 1067 ms | 55 ms |
| Reading a 21 KB message | 5.75 ms | 0.20 ms |
| Converting a fan chart | | 40 times faster |
| Reading and writing a replay | | 52 and 60 times faster |
| Baking an editor project into a chart | | 263 times faster |

Each frame does less too: the game's objects are written only when they change, idle sockets and screens cost
nothing, and Lua's memory is freed a little each frame instead of all at once, so a song no longer skips a frame for
it. Phigros++ and its mods are now under the AGPL-3.0.

## Updating

1.5.0 changes the app, so it doesn't come as an in-game update from 1.3:

- On Android, open the installer and tap **Update**. Your Phigros++ data stays.
- On iPhone and iPad, patch the game again on [phigros.tools](/phigrospp?device=ios).

The library grows from 0.90 MB to 1.89 MB and the in-game update download from 225 KB to 243 KB. The iPhone and iPad
package grows from 2.65 MB to 14.8 MB: nearly all of it is what translates shaders for Metal.

## On phigros.tools

- The [Roadmap](/roadmap) follows the suggestions and bug reports of the Discord server, each with its stage. Signed
  in, you can upvote ideas and post one with **Post a suggestion** or **Report a bug**, which the bot posts on the
  forum under your name.
- Pages update by themselves: friends coming online, challenges, favourites, votes and the rest are pushed to the
  page instead of fetched again.
- The player remembers its offset, **Kept for every chart** or **Only this chart**.
- Turning sync on in the game, or rebuilding a save on the site, first asks whether you already have a profile, so
  you sign in to it instead of making a second one.
- Saves with Legacy chart records are read whole again, and a save past chapter 9's ending plays its legacy charts.
- A [privacy policy](/privacy-policy), linked as **Privacy** in the footer, says what the site keeps and why.
- The player draws notes above every line and its image and colours judge lines by the replay's judgements.
- Phones get a pass over layouts, focus, contrast and empty states, the signed-in tab strip fits, a next target says
  why it was picked on hover, and older browsers and WebViews load the site.

## Smaller changes and fixes

- Turning sync on asks "Do you have a phigros.tools profile?": **Sign in** opens Sign in to my profile, **Make a new
  one** goes on as before.
- **Play in game** links take the songs of custom chapters.
- Charts with more lines than the game's own get room for all of them.
- A cancelled fan chart download no longer deletes the next one's, the game stays on the Fan charts song list after a
  download from it, and folders made by hand in the Files app are skipped.
- A friend's best and a challenge sent from the result screen name the right chart.
- Importing the game's save on a rooted device finds the app again.
- An editor project unzipped from the site no longer stops the game from starting, and projects list again on
  devices where they didn't.

For mod authors (all in the [Mod API](/docs/mod-api)):

- `phigrospp.zoom(z)` draws the stage smaller around the screen's middle, `phigrospp.drawn(x, y)` says where a touch
  shows on it.
- `phigrospp.charts.source`, `has`, `get` and `getter` name a chart by its site and file, and fetch the ones the device
  lacks. `song()` and `phigrospp.unlocked` take custom songs too.
- `phigrospp.jpg` makes a cover or a blurred background of an image, `phigrospp.webp` reads what the game can't.
- `phigrospp.phc` returns a chart's extras and `phigrospp.tophc` keeps them, `phigrospp.unzip` takes a filter, and
  `phigrospp.decode`'s job has `cancel()`.
- `ui.switch` takes a label that changes, and `ui.confirm`'s grid an `about` drawn under it.
- `phigrospp.json` is native: much faster, and it refuses text that isn't JSON.
- A replay names the mods calling `skin` or `hitsound`, with their version.
- `il2cpp.gc` is gone: the game's collector now always runs.
