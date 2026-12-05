---
date: 2026-12-05
phigrospp: 1.3.0
---
# Challenge a friend to beat your score

After a new best, you can send your replay to a friend as a challenge: they play the same chart with the same
modifiers, and you both hear who came out ahead. You also hear when someone beats one of your bests, and can watch how
they did it.

![](cover.svg)

## Challenges and rivals

![](result-button.webp)

- After a play that sets a new best, the result screen has **Challenge a friend** next to its retry button. Your
  replay needs to go to phigros.tools, so **Upload replays** must be on in the Profile tab of the settings.
- Tapping it lists your friends. Tapping one sends them the challenge, and a toast tells you they're challenged to
  beat your score.
- Any older replay works too: on the replays page (the clock next to Play), your own replays have a trophy next to the
  bin that does the same.
- Challenges only go to friends, only on the game's own charts, and only with a replay phigros.tools has verified. A
  replay that was just played may need a moment to arrive before it can be sent.

![](pick-friend.webp)

![](challenge-sent.webp)

- Your friend gets a toast saying you challenge them, with your score and the chart. If their game was closed, it
  comes the next time they open it, and if they were in a song, once they're back in a menu.
- Tapping the toast starts the same chart at the same level with the same modifiers, Random shuffled the same way.
  They need that chart unlocked, and can't play a challenge while they're in a room.
- Their next verified play of it settles the challenge, even when it isn't their best. You both get a toast saying
  who won and by how much, held until the end of the song if you were playing.
- A challenge lasts 7 days, and removing a friend drops the challenges still open between you.
- The [Friends](/friends) page of phigros.tools lists the challenges still open, sent and received, each with its
  score, its chart and a **Watch** button to see the replay.

![](challenge-toast.webp)

![](challenge.webp)

![](replays-trophy.webp)

![](friends-challenges.webp)

- When phigros.tools verifies a replay that beats your best on a chart, you get a toast saying who beat it and with
  what score. Tapping it downloads their replay and plays it back in your game, which needs the chart unlocked.
- **Tell me when someone beats my best**, in the Phigros++ tab of the settings, picks from whom you hear it:
  **Everyone**, **Friends only** or **None**. You only hear it while your game is open, never during a song.
- A friend sitting in a room without a password shows "In" and the room's name in your friends list. Tapping them
  offers **Join**, which takes you into their room. Rooms with a password never show there.

![](beaten.webp)

![](friend-room.webp)

## Favourites and two new mods

![](favourites-star.webp)

- On the song list, a small star sits at the top right of the cover. Tapping it adds the song to your favourites, or
  takes it away, and a toast says which. A song is one favourite whatever its level.
- **Favourites**, in the song list's bar left of **Random**, opens a page with your starred songs, the last one
  starred first. Picking one shows its levels and your record on each. Tapping a level picks it, and **Play** starts
  it from any chapter, with the modifiers you picked on the song list.
- Your favourites belong to your profile, so they're the same on every device signed in to it. A star given while
  phigros.tools can't be reached is kept and sent the next time the song list opens.
- On phigros.tools, a chart's page has a star too, and the [chart list](/charts) a **Favourites** switch that keeps
  only your starred songs.
- Songs of custom chapters and of PhiZone have no star.

![](favourites.webp)

![](chart.webp)

![](charts.webp)

- **Attempts** shows "Attempt 1" under the pause button when you start a chart. Each retry, from the pause menu, by
  holding the pause button or from the result screen, counts one more, until you go back to the song list.
- **PB pace** races your best play of a chart: under the score, a gold "+12,340" says how far ahead of it you are at
  this point of the song, and a red "-4,210" how far behind. "PB gone" shows once even a Perfect on every note left
  can't catch up, and with **Restart once the best is out of reach** on, the song starts again right then. It starts
  showing after your first best with the mod installed.

Both are in the catalog of the **Mods** tab of the game's settings, and on [phigros.tools](/mods).

![](attempts.webp)

![](pb-pace.webp)

## On phigros.tools

![](profile.webp)

- Your profile shows your RKS over time and its change since the day before, then your recent plays, ranks and the
  friends online before your best charts. Verified bests have **Watch**, and the card has your Challenge Mode rank and
  your counts for each level again.
- **Share** shares or copies the link to your profile, and **See as visitors** shows it the way others see it.
- Chart pages have **Play in game** for each level, and replay pages **Watch in game** and **Play in game**, which
  starts the chart with the replay's modifiers and seed. Each opens Phigros++ on the device, and a chart you haven't
  unlocked is only told in a toast.
- [Rooms](/rooms) lists the rooms that played, with their matches, and each verified match play has **Watch**.
- When you're not signed in, the home page shows the latest players to reach #1 on a chart and the rooms open right
  now.
- A mod's page says when its latest release came out.

![](replay-links.webp)

![](rooms.webp)

## Smaller changes and fixes

- Phigros++ 1.3.0 is much smaller: the library goes from 1.39 MB to 0.89 MB, the in-game update download from 675 KB
  to 222 KB, and the iPhone and iPad package from 3.98 MB to 2.60 MB. Its bundle changed format, so 1.3.0 comes
  through the installer: open it and tap **Update**.
- The in-game update no longer gives up when the download takes more than 30 seconds, and says which server can't be
  reached when it fails.
- The back arrow of the Friends and Rooms screens lines up with the game's own button under it.
- On phones, the buttons of a friend request on [Friends](/friends) no longer cover the player's name.
- [Records](/records) sorts song titles the same way in every browser.
- Share cards draw player names written in Korean, Greek or any Chinese or Japanese character.
- Replays of 望影の方舟Six's Error charts are now verified.

For mod authors (all in the [Mod API](/docs/mod-api)):

- Settings are saved per mod, so two mods can both have a "Size". The `tab`, `shown` and `danger` arguments of
  `setting`, `button` and the other rows became one last options table. The catalog mods Hit bursts 1.3.0 and
  Practice 1.4.0 use it.
- `phigrospp.selected()` gives the chart picked on the song list, `phigrospp.time()` the song's time and length, and
  the `hit` event carries the note's time (`hit.t`) and the play's score with that hit (`hit.score`).
- Inside a coroutine, `phigrospp.fetch` and `phigrospp.request` without a callback wait and return the status and
  body, and `phigrospp.wait` waits on any callback.
- `ui.confirm` and `ui.choose` can be called from anywhere, and wait for a menu.
- `replaying()` is true from the replay's `on("song")` on, before its first frame.
- `phigrospp.replay.action(icon, fn)` adds a button to the player's own replays on the replays page.
- `phigrospp.play` given no seed shuffles Random the way the song list does.
