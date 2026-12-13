---
date: 2026-12-13
phigrospp: 1.6.0
---
# Edit Phira charts in the game and on phigros.tools

Phigros++ 1.6.0 gives the chart editor everything a Phira chart holds: event layers, line parents and images, fake
notes, shader effects and videos, opened from and exported to `.pez`. Players are also ranked by points, which count
the game's charts and fan charts together.

![](cover.svg)

## The editor in the game

- **Events**, on the editor's top bar, swaps the lane for the five tracks of a line (**X**, **Y**, **Rotate**,
  **Alpha**, **Speed**) in the layer picked, 0 to 4. A tap makes an event one beat long, its edges drag, and tapping
  it opens its sheet: its start and end values and its easing.
- Tapping a note opens its sheet too: its type, position and tint, and whether it's fake, with its opacity, size, hit
  sound and the rest Phira gives a note.
- The line menu names, adds and switches lines, and gives one a parent to move with and an image to show.
- The top menu holds the tempo (BPM and offset), the stage (background dim and aspect), the effects and videos, the
  undo history, and **Export a .pez**.
- **Open a .pez** on **My charts** makes a project of a Phira chart, and **Edit a copy** does it for a Phira chart
  you downloaded in **Fan charts**: its images, texts and effects show while you edit.

## Effects and videos

- An effect is one of Phira's ten shaders, or a GLSL file of your own made from a template, over the screen for the
  time you give it. Each of its values stays the same or goes from one value to another with an easing.
- A video plays from the beat you pick, with its scale, opacity and dim.
- The editor shows them on its stage as the chart will play, and an effect no longer covers the editor around it.

## On phigros.tools

- The [chart editor](/editor) edits all of the above with a mouse, a keyboard or a touch screen, and opens `.pez`
  files.
- Every command has a shortcut, shown in its tooltip, and **Ctrl+K** searches them all. **Q**, **W**, **E** and **R**
  place a tap, a drag, a flick and a hold under the pointer. Shortcuts follow the keys' places, so they're the same on
  AZERTY.
- On a touch screen, a toolbar under the lane deletes, duplicates, mirrors and flips the selection, and two fingers
  zoom and move through the song.
- Pairing now sends the project's images, shaders and videos as well as its song. A game and a browser that don't
  speak the same version of the editor say which one to update instead of pairing.

## Points

- The [Leaderboard](/leaderboard) ranks players two ways: **Vanilla**, by RKS as the game counts it, and
  **Phigros++**, by points. In the game, the trophy's leaderboard opens ranked by points, and its **Points** checkbox
  switches back to RKS.
- Your points and rank show under your RKS in the settings' profile, as "Points 23,817 · #25", and on the song list
  in a bar like the data's, with a trophy.
- A play that raises your points counts them up on the result screen, under your RKS: "+58 points · #27 → #25",
  ticking higher at each step and chiming when it lands. A rise heard later, after the result screen or a save upload,
  comes as a toast, like "+308 points, you climbed from #5 to #3!".
- Points count your best on every chart, the game's and fan charts, with modifiers or without, each chart once: the
  best first, each next one worth a little less. A fan chart is worth what its notes make it on the scale of the
  game's constants, 18 at most.
- Fan chart plays with modifiers are now sent, and the replay picker's **With modifiers** lists them.
- A custom chapter can rank its plays on phigros.tools: the game sends the chart, never its song or cover, so its
  replays can be judged.

## Updating

1.6.0 changes the app, so it doesn't come as an in-game update:

- On Android, open the installer and tap **Update**. Your Phigros++ data stays.
- On iPhone and iPad, patch the game again on [phigros.tools](/phigrospp?device=ios).

## Fixes

- The editor's score and accuracy start over after **Test** instead of keeping the test play's.
- The editor's clock no longer runs into the top bar, and long titles are cut.
