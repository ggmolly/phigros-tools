---
date: 2027-01-01
phigrospp: 1.15.0-beta.5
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

- A coin is tossed on everyone's screen to decide who starts. You each pick charts to play and ban one, with 30 seconds
  per turn.
- The last chart left is the **Decider**, played after your picks.
- You both play each song at the same time, without modifiers. The next one starts when you're both ready, or after a
  minute.
- When a player leaves a song, the other chooses between **Play it again** and **0% for them**. Leaving the room loses the
  match.

![](result.webp)

The highest accuracy over all the songs wins. If it's the same, the total score decides, then a banned chart is played as
a tiebreak. Once it's over, the room adds up the songs one by one to show who won, and a tap skips it. **Rematch** draws
new charts.

The room shows the songs of the match with their illustrations. Swipe through them to see what each player got on each
one, also while the match is going on.

Up to 8 more players can spectate in the game, or 64 in a tournament's match, and anyone can watch on the room's page at
[phigros.tools](/rooms).

## Tournaments

![](bracket.webp)

**Tournaments** is a new tab next to **Rooms** and **Friends**. It needs a phigros.tools profile, so turn on **Sync** in
the settings if you don't have one.

- **Create** sets the size, from 4 to 128 players, the range and number of songs of each round, how long to wait for a
  missing player, and whether there's a match for the third place.
- Players enter with the code you give them, or with the **Invite** link. They see how many songs of each round they have
  unlocked.
- **Close entries** draws the bracket, by RKS or at random. You can still swap players or draw it again before you start.
- When a match is ready, its two players get a toast, and a tap takes them to its room. A player who doesn't show up in
  time loses it.
- You can make other players staff. They can replay a song or a match, or decide who loses it, but never in a match they
  play. Staff who don't want to play can leave the bracket and keep their role. The page of the tournament shows each
  decision and who made it.

### The songs of a match

![](match.webp)

Tap a match of the bracket to see its songs, with the accuracy and the score of both players on each. A match being
played fills in as they play.

### Match times and pause

![](calendar.webp)

- Each round can open at a day and time you choose, up to a year ahead. Everyone sees it in their own time zone.
- Once the tournament runs, tap a match and **Move** to change its time, or tap a round's name to move all its matches.
- **Pause**, in **Manage**, stops new matches from opening until you tap **Resume**. Those being played go on.

### Live bracket on phigros.tools

![](site.webp)

**Share** the tournament's page to follow it from a browser: the bracket moves as matches end, and you can watch the ones
being played.

## Fan charts shown by their illustration

![](fan-charts.webp)

The list of fan charts is now a wall of illustrations, with the level, the title and the charter on each.

![](fan-chart.webp)

Tap one to open its page, with its charter, illustrator, rating, date and description. **Download**, **Play**, **Update**,
**Edit a copy** and **Delete** are there, and a swipe goes to the next chart.

## Fan charts' points

What each fan chart is worth was computed again. Drags no longer count, and the hardest charts are no longer overrated:
one shown at 18 is now at 17.6. Your points moved with it, by a few percent at most for nearly everyone. The points of
plays with Nightcore, Half Time or Random follow the same change, and RKS doesn't move.

## Updating

1.15.0 is in beta. To try it, set **Updates channel** to **Beta** in the settings' **Phigros++** tab, tap the toast on
the chapter screen, then **Update**. It comes as an in-game update when you have 1.13 or later, on Android and iOS. An
older version can only spectate 1v1 rooms.

## Smaller changes and fixes

- The screens of Phigros++ now have a blurred illustration behind them, and their buttons and lists look more like the
  game's.
- **Restart the game**, in the settings, closes and opens the game again on Android.
- In a room, a long name is cut before the level and the modifiers instead of running under them.
- The message telling you a level is locked in a room now fits on the screen.
- Spectators of a room are told when they can't watch a player because they don't have the chart.
- A link to a fan chart no longer asks to install a mod that doesn't exist.
- On Discord, a release now pings the members who picked the Stable or Beta role instead of everyone.

## For mod authors

- `ui.carousel` goes through pictures with a swipe, `ui.rows` takes `columns` to make a wall of cards, and `view.tiles` is
  a row of values, each over its label.
- `ui.backdrop` takes a texture too.
- `was`, an option of `setting`, is the label a setting had before you renamed it, so players keep their value.
- `ui.slider` picks a value or a range, and `ui.segments` one of a few choices.
- `ui.moment` is a calendar to pick a day and a time.
- `ui.animate` moves, scales, turns or fades a piece, `ui.sparks` throws the squares of a Perfect, and `ui.sound` plays a
  sound of the game's menus.
- `ui.confirm` takes a `body`, a function that draws your own controls between the message and the buttons.
- `view.player` takes the width a player must fit in, as `ui.player` does. The number goes first, then the name is cut.

The [Mod API](/docs/mod-api) has the details of each.
