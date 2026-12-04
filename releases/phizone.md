---
date: 2026-12-04
phigrospp: 1.1.0
---
# Play the community's charts from PhiZone

Phigros++ 1.1.0 brings the charts players share on [PhiZone](https://www.phi.zone) into the game: find one, download
it and play it from a chapter of its own.

![](cover.svg)

## The PhiZone chapter

- The **PhiZone** chapter comes after Legacy and shows before you download anything. Tapping it, or the search button
  on the chapter screen and in its song list, opens PhiZone's charts, newest first.
- Each row shows the song, its artist, the charter and the level. A check marks the charts you have, and **Update**
  the ones changed on PhiZone since you downloaded them.
- **Filters** narrows the list by title, charter, level, difficulty and **Ranked only**, sorts it by **Most played**,
  **Most liked**, **Best rated** or difficulty, and can **Show** only the charts you have downloaded or not.
- Tap a chart to **Download** it, then **Play**, **Update** or **Delete** it. Deleting a chart removes its files from
  your device and keeps its records.

## Downloaded charts

- Charts made with Re:PhiEdit or PhiEditor are converted for the game as they download. What the game can't draw,
  like fake notes, textures and texts, is left out.
- Charts come from PhiZone straight to your device: phigros.tools doesn't keep them, and your plays of them aren't
  shared with your friends or phigros.tools.

## Updating

- On Android, Phigros++ updates in the game as usual.
- On iPhone and iPad, this release needs the game patched again: patch your copy of Phigros on the
  [Phigros++ page](/phigrospp?device=ios), then install the new `Phigros++.ipa` with SideStore or AltStore as before.

## Fixes

- With **Instant restart** on, tapping Back in Doppelganger's anomaly plays Evanescent again instead of starting
  Doppelganger over, so Evanescent can be unlocked.
- A custom song that starts at once, like a room's, waits for its music before its notes move.
- On a custom song, the clock next to Play lists the replays recorded on your device instead of looking for some on
  phigros.tools, which keeps none.
- When Phigros++'s own code runs into an error, it tells phigros.tools what broke, the screen and song you were on and
  what it ran on (versions, system, language, screen size, mods from GitHub), so it can be fixed without a report.
  Nothing in it says who you are, your private charts and PhiZone's are never named, and errors of mods from GitHub
  are never sent.
