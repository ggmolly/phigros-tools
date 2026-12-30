---
date: 2026-12-30
phigrospp: 1.13.0
---
# Jailbreak support, less memory and safer mods

Phigros++ 1.13.0 installs right on a jailbroken iPhone or iPad, and its own code takes half the memory it did. Every
mod now runs in a sandbox, where your phigros.tools key and your files are out of its reach.

![](cover.svg)

## An installer for jailbroken iPhones and iPads

![](installer.webp)

Phigros++ now installs from Sileo or Zebra. Its installer makes Phigros++ from the Phigros you have, right on the
device, so there's no computer to plug in, no IPA to prepare and nothing to sign again every week.

1. On the device, open [apt.phigros.tools](https://apt.phigros.tools) and tap **Add to Sileo** or **Add to Zebra**.
2. Install the **Phigros++ Installer** package.
3. Open **Phi++ Installer** on the home screen and tap **Install Phigros++**. The button then becomes **Open
   Phigros++**.

What it needs:

- an iPhone or iPad with iOS or iPadOS 15 or later, and a rootless jailbreak such as Dopamine
- Phigros 4.0.3, 4.0.4, 4.0.5 or 4.2.0
- about 3 GB of free space, for a second copy of the game

What it does:

- Phigros++ is an app of its own next to Phigros, whose game and save stay as they are.
- **Copy my save**, new on these devices, brings your records, unlocks and settings over from Phigros. It's on the
  welcome of an empty save, and behind **Bring my save over** on the Profile page of the settings.
- **Stable** and **Beta** pick which releases it follows, and you can go back from one to the other.
- Every release is checked against the release key of Phigros++ before it's used. The package carries one, for when
  GitHub can't be reached.
- When Phigros is updated, or Phigros++ needs a new app, the button reads **Update Phigros++** and your data stays.
  The other updates come inside the game, as everywhere else.
- Your mods and charts are in the `phigros++` folder of the Files app.
- Removing the package removes Phigros++ too, and leaves Phigros.

**Discord status** works there too: link your account in the settings. The installer is brand new and was only tried on
an iPad with iPadOS 18.6 and Dopamine so far: if it fails on yours, send us a screenshot of its **Details** on Discord.

Without a jailbreak nothing changes: [phigros.tools](/phigrospp?device=ios) patches the game in your browser.

## Half the memory

Phigros++ used to read the full description of every part of the game it touched, and keep it. It now looks up only
what it uses, when it uses it. Measured on an iPad 7, in the same song, against 1.12.2:

- **Memory in the menus**: 14.0 MB before, 6.6 MB now.
- **Memory at its highest during the song**: 17.8 MB before, 9.7 MB now.
- **Time taken from each frame of the song**: 0.71 ms before, 0.44 ms now.

A Pixel 8a gives about the same memory, 6.7 MB in the menus and 10.2 MB during the song. With the nine mods of the
catalog on at once, it's 7.6 MB and 13.3 MB. The time per frame didn't change on Android.

This is the memory of Phigros++ and its mods, not of the whole game. It helps most on the devices that have little of
it.

## A sandbox for every mod

Until now a mod could do everything Phigros++ does, reading the key of your phigros.tools profile included. Mods now
run in a sandbox named **Samuelle**, which only gives them what a mod needs.

- It holds the mods of the [catalog](/mods), those you install from GitHub and those you put in `phigros++/mods/`
  yourself. Rooms, friends, the editor and the rest of Phigros++ come in its signed release and stay out of it.
- A mod can't reach your profile's key or your 16 words, change your name or self-introduction, nor touch the files of
  other mods.
- Of Android or iOS, it only gets the share sheet, the file picker, where you pick the file yourself, and what your
  device is.
- It reads its own folder and your replays, and only writes in a folder kept for it.
- Of the roughly 13,000 classes inside the game, Unity's and .NET's included, 417 are open to mods. The ones that sign
  you in, open files or use the network aren't.
- A mod from outside the catalog still installs behind a warning, which now reads "Nobody reviewed this mod. It can
  change how the game plays and looks. It can't reach your phigros.tools key or your files, and it asks you before it
  uses the internet."

A mod still changes the game, which is what it's for. It sees your screen, with your name and what you type in a
room's chat, and a badly made one can slow the game down or crash it, so keep to the ones you trust.

## A mod asks before it uses the internet

- A mod that wants the internet names each site it talks to and says why. Phigros++ then asks you whether to allow it,
  before installing it: **Allow and install** or **Don't install**.
- Opening a web page in your browser is asked the same way.
- It's all or nothing: refusing installs nothing, and keeps the version you had if it was an update. An update only
  asks again when it wants something new.
- What you accepted is listed on the mod's page, under "You allowed it to:".
- A mod then only reaches the exact sites you saw, over an encrypted connection.
- None of the catalog's nine mods asks for anything today.

## Every release in the catalog is reviewed

- Each release of a mod of the catalog is now read before you get it. The game checks that the files it downloads are
  the very ones that were reviewed, and refuses any other with "this release wasn't reviewed yet".
- When an author publishes a new version, you keep the last reviewed one until the new one is reviewed too. The [mods
  page](/mods) lists that same release.
- **PB pace**, **Phira skins** and **Practice** have a new version made for the sandbox: update them in the Mods tab.
  The six others work as they are.

## Questions only you can answer

The questions that matter most still look like the game's own, but Android or iOS now draws them over the game, where
a mod can't read or answer them:

- showing your 16 words, signing in, the code for another device and signing out
- bringing a save over, replacing yours, and copying the one of Phigros
- installing a mod, what it's allowed to do, and uninstalling it
- the password of a room, when you create or join one

Every mod is paused while one is open, and the button that says yes only works after a second, so a tap meant for
something else doesn't answer. On Android, the keyboard is asked not to learn what you type there.

A mod could still draw a question that looks like one of these, so only type your 16 words after tapping **Sign in to
my profile** yourself.

## Your save is guarded

With or without a mod, Phigros++ now checks what the game is about to save:

- A record never goes down: a lower score or accuracy, or a lost full combo, isn't saved. Neither is a score above
  1,000,000 or an accuracy above 100%.
- What you unlocked with a key, like a song or an illustration, stays unlocked.
- Your data only goes down when you buy a song.
- Loading another save still replaces everything, once you agreed to it.

A record made with a mod from outside the catalog isn't sent from your save, as before: only its replay counts, once
phigros.tools has judged it. Phigros++ used to hold back the score alone, and now does it for the accuracy and the
full combo too.

## When a mod goes wrong

- When three starts in a row end within 30 seconds, the next one runs without your installed mods, and a toast says
  so. They come back at a later launch, once that one ran for 30 seconds or you changed a mod, so you have time to
  turn off the one that stops the game.
- The **Mods** tab is there before any mod loads, so none can keep you from removing it.
- When you can't even reach that tab, the [Samuelle page](/docs/samuelle) of the docs gives the link that opens the
  game with every installed mod off.
- Updating a mod you had turned off no longer turns it back on.

## Updating

1.13.0 changes the app, so it doesn't come as an in-game update. Your save and your Phigros++ data stay, and it runs
on the same versions of Phigros as 1.12.2.

- **On Android**: open the Phigros++ Installer and tap **Update Phigros++**.
- **On iPhone and iPad**: patch the game again on [phigros.tools](/phigrospp?device=ios), even if you did it recently,
  and install it over the one you have.
- **On a jailbroken device**: update the **Phigros++ Installer** package in Sileo or Zebra, then open **Phi++
  Installer** and tap **Update Phigros++**, rather than going to phigros.tools as the game suggests.

Mods you installed before stay installed, with their settings.

## Smaller changes and fixes

- On a rooted Android device, **Copy my save** goes back to the title screen with your save loaded, instead of closing
  the game.
- Since 1.12.2, which had no note of its own, the in-game leaderboard, the rooms and the friends list show a spinner
  while they load, and the points you win on the result screen drop in like the RKS.
- On Android, a play is no longer left unranked because of a file that only has the name of a cheating tool.
- Two mods with the same name, from different authors, no longer share their settings. Yours are carried over.
- A mod's setting that can't be shown is left out, and the others still show.
- When one of Phigros++'s own parts has failed 10 times, it tries again after 5 seconds instead of staying off.
- Cancelling or finishing a download closes its own dialog, never another one opened over it.
- A custom song with a very short id no longer keeps some of the game's own songs from being saved, and one named with
  the id of a game's song no longer hides it.
- Lua files left in `phigros++/core/`, or replacing one of Phigros++'s own mods, no longer run on players' devices:
  only its signed release can change Phigros++ itself.
- Error reports sent to phigros.tools say "custom" instead of the id of a custom song.

## For mod authors

Six of the nine mods of the catalog run unchanged. The rules are on the [Samuelle page](/docs/samuelle), and the [Mod
API](/docs/mod-api) marks what is now kept for Phigros++'s own mods.

### Asking for the internet

A `mod.json` at the root of `mod.zip`, next to `init.lua`, says what the mod asks for and why:

```json
{
  "permissions": {
    "network": {
      "hosts": ["api.example.com"],
      "why": "Shows the difficulty votes of each song"
    },
    "links": { "why": "Opens the guide of a song" }
  }
}
```

- `network` opens `phigrospp.fetch`, `phigrospp.socket` and `chapter{ url = }` to up to 6 exact hosts, over `https://`
  and `wss://`. Redirects aren't followed. `links` opens `phigrospp.open`, which shows a page in the browser.
- The player reads up to 120 characters of each reason, and an unknown permission stops the install.
- A single `mod.lua` has no `mod.json`, so it gets no permission. A mod you push to `phigros++/mods/` gets what it
  asks without a question.

### What changes in a mod

- `phigrospp.root` is now your mod's own folder, kept through its updates. What it saved in `phigros++/` before isn't
  moved, except for PB pace and Phira skins.
- `io`, `os.remove`, `os.rename` and `CS.System.IO` are gone: use `phigrospp.read` and `write`, and the new
  `phigrospp.exists`, `list` and `remove`.
- `package`, `dofile`, `loadfile`, `rawset`, `string.dump`, `__gc` and all of `debug` but `debug.traceback` are gone.
  `os` keeps its time and date functions, and `load` takes text only.
- `require` only finds your own files. Mods talk to each other with `phigrospp.emit` and `on`.
- A class out of [classes.txt](https://github.com/ggmolly/PhigrosPlusPlus/blob/main/phigrospp/samuelle/classes.txt) is
  an error saying "or not for mods". If yours needs one, open an issue naming it and what for.
- Some classes and methods have a replacement:
  - `TouchScreenKeyboard` and `InputField`: `ui.ask`, or `ui.field` with its `done`
  - `Button.onClick`: `ui.tappable` or `phigrospp.click`
  - `UnityWebRequest`: `phigrospp.fetch`
  - `Application.OpenURL`: `phigrospp.open`
  - `StartCoroutine`: `after` and `every`
- `songs()`, `playing()` and `phigrospp.selected()` give a song's id and levels, which `SongsItem` and
  `LevelStartInfo` no longer do.
- Tables are copied between your mod and the API: call `songs()` or `stats()` again to see what's new, and give
  `ui.rows` its list again when it changes.
- `ui.video` takes a file, no longer an address. `ui.close` only closes your own dialog.
- Wait with `phigrospp.wait`: `coroutine.running()` is nil in a coroutine your mod didn't make.
- A mod has 64 hooks at most. A method of fewer than four instructions, as most getters are, can't be hooked: hook
  what calls it.
- `phigrospp.private`, `request`, `signed`, `channel`, `presence`, `presenceAvailable`, `discordAccount` and `spent`,
  and `phigrospp.charts.get`, `publish` and `remove`, are kept for Phigros++'s own mods.

### New in the kit since 1.12.1

- `ui.rows` draws a list of the game's slanted rows, a page at a time, with its spinner, its empty text and its
  errors.
- `ui.player` draws a player with their avatar, name and tags, `ui.field` a text box, `ui.chip` a slanted chip under
  the player's bar, and `ui.menuFont` gives the font of the menus.

### Publishing

- A new version still only takes a tag. Players get it once it's reviewed, and until then keep the one before.
- To list a mod, open a pull request with your key and its repository, never with a version or a hash: the reviewer
  writes those.
- File names are plain ASCII, and two can't differ only by their case.
- Get the new `mod.mjs`: its `eval` turns the developer mode of the device on. What it runs has the rights of
  Phigros++, so try your code in a mod too.
