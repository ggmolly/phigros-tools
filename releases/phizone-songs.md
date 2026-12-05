---
date: 2026-12-05
phigrospp: 1.2.0
---
# PhiZone songs load right away

Phigros++ 1.2.0 reads the songs of PhiZone's charts itself instead of leaving them to the system. They now play on
iPhone and iPad, where they never loaded, and load about twenty times faster on Android.

![](cover.svg)

## PhiZone songs

- On iPhone and iPad, a chart downloaded from PhiZone never loaded, however long you waited. Its song now loads like
  any other.
- On Android, a PhiZone song took from ten seconds to a minute to load. A four-minute song that took 17 seconds on
  our tablet now takes less than one.
- On iPhone and iPad, the **Phira skins** mod plays a skin's own hit sounds instead of the game's.
- In the PhiZone chapter's song list, **Search** moved to the top bar, next to **Random** and **Settings**. Next to
  Play, the **Modifiers** switch covered it on some screens.

## Updating

- On Android, open the Phigros++ installer and tap **Update**.
- On iPhone and iPad, this release needs the game patched again: patch your copy of Phigros on the
  [Phigros++ page](/phigrospp?device=ios), then install the new `Phigros++.ipa` with SideStore or AltStore as before.

## Fixes

- Tapping a button twice in a row, like **Sign in another device**, opened two popups and left one that no button
  could close. A button now waits for what it started, and every popup closes on its own.
- Tapping Back twice while leaving the chart editor, or deleting the chart a paired browser had just opened, no
  longer raises an error.
