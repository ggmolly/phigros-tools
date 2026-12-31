---
date: 2026-12-31
phigrospp: 1.14.0
---
# Detailed stats on the result screen

The result screen now has a **Stats** page: where you hit each note, how early or late, and the 10 seconds that cost you
the most accuracy. Rooms also keep your place when your connection drops.

![](cover.svg)

## Stats page

![](result.webp)

Under the judgements, a strip now shows how early or late your hits were, their mean and your timing accuracy. It's on
every result screen, a replay's too, and the **Stats** button next to retry opens the rest:

![](stats.webp)

- **Where notes were hit** places every note on the screen, in the colour of its judgement.
- **Offsets** shows how early or late you hit, over the judgement windows of the play, Hard Rock's and Easy's
  included.
- Under them is the whole song: each hit at its time, a tick for each miss, and the 10 seconds that cost the most
  accuracy lit up.
- Twelve numbers close the page, such as your unstable rate, your longest row of perfects, the most notes per second you
  held for 3 seconds, and your accuracy on each kind of note and on each half of the screen.
- When your hits are 8 ms or more off on average, the page says how far to move the game's **Chart Offset**. On a fan
  chart, a button moves the offset of that chart alone.

## Practise button on the result screen

![](practise.webp)

- With the [Practice](/mods/ggmolly/phigrospp-practice) mod, the result screen has a **Practise** button. It starts the
  song again on the 10 seconds that cost the most, paused and in a loop, with your mistakes on the timeline.
- **Watch replay** opens the play you just made at once. An older replay prepares once, behind a bar that shows how far
  it is, and going back in it no longer moves its mistakes.

## Automatic reconnection in rooms

![](room.webp)

- When your connection drops, the room says **Reconnecting...** and comes back by itself, for about two minutes and
  without asking for the password again. Until then the others see you **Away**.
- The host reads who the room is waiting for, and is asked before starting without someone who is still downloading the
  chart.
- When you don't have the room's fan chart, **Download** takes the place of **Ready**, and the others see
  **Downloading** on your row.
- The room's scores stay on the result screen until everyone is done, then the final ranking takes their place with you
  in gold. A player who passes another now slides to their new place.

## Whole-song bar and audio import in the chart editor

![](editor.webp)

- In the game, a bar over the timeline holds the whole song: drag it to go anywhere. Tapping the time asks for a beat to
  go to.
- **New chart** fills in the title from the name of the audio file you pick.

![](new-chart.webp)

- On [phigros.tools](/editor), open an audio file or drop it on the list of your charts to start one with it. Charts and
  the zips you exported open the same way.

## phigros.tools

### Advanced stats on replays

![](analysis.webp)

Under each replay, the site now shows its hit timing, its timing over the song, where the player touched the screen and
how each type of note went. Pick a mistake to watch it.

### Mobile UI redesign

![](phone.webp)

- Turn your phone sideways and the player fills the screen, with bigger buttons and a bar you can drag with a thumb.
- One menu now reaches every page.
- The magnifier finds any song, page, mod or player by its name. On a computer, it's also Ctrl+K.

### Difficulty curves on charts

![](song.webp)

Each level of a song shows its difficulty from start to end, and **Hardest at** plays it from there. The player's bar
shows the same curve.

### QR codes to open the game

![](dialog.webp)

**Play in game** and the other links to the game show a code to scan when you're on a computer.

### Profiles without an uploaded save

Your profile works before you upload a save: it shows the plays your game sent, your records and your RKS from them.

## In-game changelogs

![](update.webp)

From the next update on, the popup says what's new, and **What's new** opens these notes in the game with their
pictures. The Phigros++ tab has a **What's new** row too.

## Updating

1.14.0 comes as an in-game update when you have 1.13, on Android and iOS: tap the toast on the chapter screen, then
**Update**. Then update **Practice**, **PB pace** and **Attempts** in the **Mods** tab, their new versions need 1.14.0.

## Smaller changes and fixes

- A toast tells you when one of your mods has an update, and opens the **Mods** tab when you tap it.
- When the check for updates fails, the Phigros++ tab says so and lets you try again.
- Once you changed a setting, its tab ends with **Back to defaults**.
- Android's back button closes the pages and popups of Phigros++, whose buttons now sound like the game's.
- The toast that says Phigros++ was updated stays on screen instead of going away with the reload.
- **PB pace** keeps going when you use **SKIP**.
- The grade shown while you play follows the scoring of Challenge Mode when you're in it.
- The RKS you gained no longer breaks the result screen of a save whose RKS isn't a number.
- The arrow of the timing bar starts again from the middle when you restart.
- Tiles no longer run past the slanted edge of a popup, such as the welcome of an empty save.
- A long name is cut instead of running over the numbers of the leaderboard.
- Since 1.13.0, the game opens again on the chapter you left, a replay opened from **All Songs** goes back there,
  restarting works after the song has ended, and signing in to TapTap goes through its website.
- On phigros.tools, exporting a chart as a `.zip` keeps its images. The zips you exported before don't have them, so
  export those charts again.
- Going back to a list on the site returns to where you were in it.
- Signing in to another profile signs the browser out of the one before, instead of coming back to it when the page
  reloads.
- The site works again on browsers that haven't been updated for a while, signing in included.

## For mod authors

- `ui.hud("left")` and `ui.hud("right")` give your mod a line of text over the song. The lines of every mod stack, hide
  during the pause and go when the song is left.
- `ui.againButton` adds a button to the result screen that plays the same chart another way.
- `{ "needs": "1.14.0" }` in `mod.json` says the oldest Phigros++ your mod works on. An older game keeps the version it
  has and tells the player why.
- `phigrospp.replay.marks()` also gives the mistakes of the play going on or just ended, and `ui.colours` has the colours
  of the judgements.
- `ui.tappable` and `ui.clone` play the game's own sounds, and `ui.player` cuts a name to the width you give it.

The [Mod API](/docs/mod-api) has the details of each.
