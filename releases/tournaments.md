---
date: 2027-01-02
phigrospp: 1.15.0
---
# Tournaments of 1v1 matches

You can now host a tournament for up to 128 players. Its matches are a new kind of room, where two players pick and ban
the charts they play against each other. **srxomoiden** designed both.

![](cover.svg)

## 1v1 picks and bans

**Create a room** now asks what to play: **Free play** is the room you know, and **1v1 picks and bans** is a match
between two players.

![](settings.webp)

You choose a range of constants and how many songs the match has, 3 or 5. The game then draws charts of that range among
the IN and AT you both have unlocked.

![](ban.webp)

- A coin is tossed on everyone's screen to decide who starts. You each pick one chart to play, or two in a match of 5
  songs, and ban one. A turn lasts 30 seconds, then a chart is taken at random.
- The last chart left is the **Decider**, played after your picks.
- You both play each song at the same time, without modifiers. The next one starts when you're both ready, or after a
  minute.
- When a player leaves a song, the other chooses between **Play it again** and **0% for them**, and it's played again if
  they don't choose within 30 seconds. Leaving the room loses the match.
- Staying out of the app or in the pause menu for more than 30 seconds during a song counts as leaving it.
- A player who loses their connection has 2 minutes to come back, and the room counts them down. If they were playing, the
  song goes on without it and the room gets what it missed once they're back.

![](result.webp)

The highest accuracy over all the songs wins. If it's the same, the total score decides, then a banned chart is played as
a tiebreak. Once it's over, the room adds up the songs one by one to show who won, and a tap skips it. **Rematch** draws
new charts.

The room shows the songs of the match with their illustrations. Swipe through them to see what each player got on each
one, also while the match is going on.

Up to 8 more players can spectate in the game, or 64 in a tournament's match, and anyone can watch on the room's page at
[phigros.tools](/rooms), with the password if the room has one.

## Tournaments

![](bracket.webp)

**Tournaments** is a new tab next to **Rooms** and **Friends**. It needs a phigros.tools profile: if you don't have one,
turn on **Sync to phigros.tools** in the settings' **Profile** tab.

- **Create** sets the size, from 4 to 128 players, the range and number of songs of each round, how long to wait for a
  missing player, and whether there's a match for the third place.
- Players enter with the code you give them, or with the **Invite** link. They see how many songs of each round they have
  unlocked.
- **Close entries** draws the bracket, by RKS or at random. You can still swap players or draw it again before you start.
- A removed player can't enter again with the same code. Make a new one to let them back in.
- A player who can't play taps their match in the bracket and chooses **Give up**, which makes their opponent win it.

### Reminder of your match

![](reminder.webp)

When your match is ready, a toast gives you your opponent and the time you have left. Tap it to go to the room. It comes
back every minute until you're there, and a player who doesn't show up in time loses the match.

### Running it with your staff

![](manage.webp)

Before the tournament starts, tap a player who entered and choose **Make staff** so they can help you run it. Once it
runs, **Manage** lists the matches being played, and says first who is missing and for how long the room still waits.

- Tap a match to replay a song or all of it, or to decide who loses it. Nobody can do that in a match they play, and a
  match can't be replayed during one of its songs.
- A match that is over can still be replayed or given to the other player, until the next match of its players draws its
  charts.
- When two players have too few songs in common, the range of their match widens by itself until they have enough. A match
  that still can't start is flagged in **Manage** and in the bracket: make one of them lose to go on.
- In a match's room, tap a spectator to remove them.
- Staff can leave the bracket and keep their role, or give it up with **Leave the staff**.

The page of the tournament shows each decision and who made it.

### The songs of a match

![](match.webp)

Once a match is over, tap it in the bracket to see its songs, with the accuracy and the score of both players on each. The
room of a match being played shows the same songs, and fills them in as they play.

### Match times and pause

![](calendar.webp)

- Each round can open at a day and time you choose, up to a year ahead. Everyone sees it in their own time zone.
- Once the tournament runs, tap a match and **Move** to change its time, or tap a round's name to move all its matches.
- **Pause**, in **Manage**, stops new matches from opening until you tap **Resume**. Those being played go on, and
  the rooms still waiting for their players close until then.

### Live bracket on phigros.tools

![](site.webp)

**Share**, at the top of the bracket, sends the link of the tournament's page. The bracket moves there as matches end.
Open a match to see both players' results on each song, or one being played to watch it without an account.

The [Rooms](/rooms) page lists the tournaments being played, and those that ended in the last 7 days.

## Fan charts shown by their illustration

![](fan-charts.webp)

The list of fan charts is now a wall of illustrations, with the level, the title and the charter on each.

![](fan-chart.webp)

Tap one to open its page, with its charter, illustrator, rating, date and description. **Download**, **Play**, **Update**
and **Delete** are there, with **Edit a copy** for the charts of Phira, and a swipe goes to the next chart. On mobile
data, the page keeps the small illustration of a chart you haven't downloaded.

## Fan charts' points

What each fan chart is worth was computed again. Drags no longer count, and the hardest charts are no longer overrated:
most of those that were at 18 went down, while many below 15 are worth a little more. Your points moved with it, by a
few percent at most for nearly everyone. The points of plays with Nightcore, Half Time or Random follow the same
change, and RKS doesn't move.

## The constants of every chart

**Full difficulty constants** is a new mod that shows 13.2 instead of 13 wherever the game writes a level: the song lists,
Challenge Mode, during a song and on the result screen. Install it from the **Mods** tab. It's the mod of zmijaNC,
rewritten so long lists don't lag.

## New look of phigros.tools

Every page of [phigros.tools](/) was drawn again, the docs and the chart editor included. Buttons, lists, sliders and
dialogs now look the same everywhere, with the slanted shapes of the game.

- The page of a song shows the other songs of its chapter and artist by their covers, and the page of a chapter shows the
  other chapters the same way.
- In [Charts](/charts), the filters are in a row of boxes, and the star shows only your favorites.

## Updating

1.15.0 comes as an in-game update when you have 1.13 or later, on Android and iOS: tap the toast on the chapter screen,
then **Update**. From an older version, update with the
[Phigros++ Installer](https://github.com/ggmolly/PhigrosPlusPlus-Installer/releases/latest) on Android, or patch the game
again on [phigros.tools](/phigrospp?device=ios) on iPhone and iPad. Before 1.15.0, you can only spectate 1v1 rooms.

On iPhone and iPad, patching the game again is optional. It makes the **Share** buttons open the share sheet of iOS, where
they otherwise copy to the clipboard, and lets you pick a chart's **Cover** from your files in the editor.

## Smaller changes and fixes

- The screens of Phigros++ now have a blurred illustration behind them, and their buttons and lists look more like the
  game's.
- **Restart the game**, in the settings' **Phigros++** tab, closes and opens the game again on Android.
- The Fan charts chapter and the other added chapters stay on the chapter screen after you update Phigros++ or turn a mod
  on or off there.
- The first three players of a leaderboard are in gold, silver and bronze.
- An empty list has a button for what to do next, such as **New chart** in the editor or **Add a friend**.
- Phigros++ is now written in US English: **Favourites** is **Favorites**, and **Judgement counts** is **Judgment
  counts**. Your settings keep their value.
- On a rooted Android device, copying your save from Phigros closes and opens the game again, as going back to the title
  screen could freeze it.
- In a room, your play still counts when your connection drops during the song and comes back within
  30 seconds.
- A room tells you when your song took too long to load and counts as left.
- A long name is cut before the level and the modifiers of a room instead of running under them.
- The message telling you a level is locked in a room now fits on the screen.
- Spectators of a room are told when they can't watch a player because they don't have the chart.
- When PhiZone and Phira can't be reached, the list of fan charts has a **Try again** button.
- A folder that isn't a downloaded chart no longer breaks the Fan charts chapter.
- A link to a fan chart no longer asks to install a mod that doesn't exist.
- Signing in to TapTap tells you when TapTap can't be reached instead of stopping there.
- The **Mods** tab names the original author of a mod made from another one.
- The Phigros++ Installer for Android says why an install failed, such as how much storage is missing. If you close
  Android's confirmation without answering, **Accept the install** opens it again.
- On Discord, a release now pings the members who picked the Stable or Beta role instead of everyone. Betas are posted
  there too and ping the Beta role only.

## For mod authors

- `phigrospp.native` is gone. `phigrospp.app` tells which release the game was patched with.
- On iOS, mods can hook any method of the game's own classes that Samuelle allows, and `phigrospp.pick` and
  `phigrospp.share` open the system's file picker and share sheet. The game has to be patched with 1.15.0 or later for
  these: an in-game update isn't enough.
- `phigrospp.levels` writes the level of every chart but the SP ones your way, and `phigrospp.level` gives one as the game
  shows it. The `level` that `on("song")` gives is written that way too: use the `constant` of `song(id).charts` to
  calculate with it.
- Screens made with `ui.view` get the new look without a change: a blurred illustration behind them, and several titles
  shown as tabs.
- `ui.rows` takes `columns` to make a wall of cards, and an `icon` and an `action` to show when the list is empty.
  `view.tiles` is a row of values, each over its label, and `view.badge` puts an icon where a row's cover would be.
- `ui.backdrop` puts a song's blurred illustration behind a panel, and `view.backdrop` changes the one behind a
  screen.
- `view.show(screen, true)` changes the screen shown without sliding.
- `phigrospp.webp` takes the width to scale a wider image down to, on Android.
- `was`, an option of `setting`, is the label a setting had before you renamed it, so players keep their value.
- `ui.slider` picks a value or a range, and `ui.segments` one of a few choices.
- `ui.moment` is a calendar to pick a day and a time.
- `ui.animate` moves, scales, turns or fades a piece, `ui.sparks` throws the squares of a Perfect, and `ui.sound` plays a
  sound of the game's menus or of a note hit.
- `ui.confirm` takes a `body`, a function that draws your own controls between the message and the buttons.
- `view.player` takes the width a player must fit in, as `ui.player` does. The number goes first, then the name is cut.
- `node mod.mjs eval` no longer misses the game's answer, and says so when none comes within 30 seconds.
- The components of phigros.tools are shown at [ui.phigros.tools](https://ui.phigros.tools), for React sites in the look
  of Phigros.
- Put `{ "needs": "1.15.0" }` in your `mod.json` when you use any of these.

The [Mod API](/docs/mod-api) has the details of each.
