---
date: 2026-12-03
phigrospp: 1.0.0
---
# Make your own charts

Phigros++ 1.0.0 comes with a chart editor: make a chart for any song file in the game or on phigros.tools, and pair
the two to work on the same chart on both screens at once. It is also the first release that isn't a beta.

![](cover.svg)

## In the game

- The pencil next to the leaderboard on the chapter screen opens **My charts**. **New chart** asks for a title, a
  song file of 8 MB at most and its BPM.
- A chart opens paused under the editor. Pick **Tap**, **Drag**, **Flick** or **Hold** and touch the lane to place
  notes on the beat, on any line of the chart.
- **Pointer** selects notes to move, flip or mirror them, and **Erase** removes the ones you touch.
- **Test** plays the chart from two seconds before the playhead, then brings the editor back.
- Every chart with a song is in the **My charts** chapter, where it plays like any other song. Nothing of it is told
  to your friends or to phigros.tools.

## On phigros.tools

![](browser.webp)

- The [chart editor](/editor) starts a **New Chart** from your song, or opens a `.phc` file with **Open a File**.
- Each line moves with events on its **X**, **Y**, **Rotate**, **Alpha** and **Speed** tracks, each with its own
  easing.
- **Timing** holds the tempo points and the offset, and finds a BPM from your taps along with the music.
- **Check** lists what would go wrong in the game, like a hold that is too short or a note past the end of the song.
- **Export** gives the chart as a `.phc` file, or the whole song folder as a `.zip`.

## Both at once

- **Pair**, in the game's editor, lists the browser windows that have the editor open and are signed in to your
  profile. Pick one, then type in it the 4-digit PIN the game shows.
- Once paired, the project open on one end opens on the other, and an edit made on one shows on the other as it's
  made.
- Play, pause and seeking move both ends. The sound comes from the end where you pressed play, and **Hear it here**
  takes it.
- A project only goes from your device to your paired browser and back. phigros.tools passes it on and keeps none of
  it.

## Updating

- On Android, open the Phigros++ installer and tap **Update**.
- On iPhone and iPad, this release needs the game patched again: patch your copy of Phigros on the
  [Phigros++ page](/phigrospp?device=ios), then install the new `Phigros++.ipa` with SideStore or AltStore as before.
- Phigros++ can't pick a song file on iPhone and iPad, so a new chart starts on phigros.tools there, in a browser
  paired with the game.

## Fixes

- A play's replay is sent again for a chart whose record came from a rebuilt save, and **Force sync** sends the best
  one.
- A save counts for one profile only: signing in to another profile brings that profile's own save over.
