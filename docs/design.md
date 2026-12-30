# Design

> **Status:** the weekly screen, history, roadmap and spinners are built, and the images are screenshots with sample data. The phone view is built too, and works from a real iPhone's Home Screen.

The app should feel like a set of cut-paper prints pinned to warm paper: bold, handmade and a little loud. Each objective is a print with its own drawing. Orange belongs to winning.

## This week, on the Mac

![This week screen: a large question, an Ableton counter and release status, a strip with the track Night Drive and its four steps, four colored prints with a drawing on each, and 52 weekly squares](images/this-week-mac.png)

- The question comes first, and the prints answer it.
- The two shapes beside the question show progress toward the monthly Ableton minimum.
- Under them, one more shape shows whether this month has its SoundCloud post, and a line links to the last release.
- The strip above the prints names the track being finished. A shape for each step turns orange once it is behind me. Without a track, it asks which one I'm finishing.
- The year is a sheet of paper squares, one per week. An orange square is a week won, and this week has an outline.
- A completed objective's print fades to `off`, so what is left to do stands out. An orange frame, a seal with a check, and the word "Completed" show that it is done, not unavailable. It can still be opened.
- In an Ableton-only week, a line above the menu explains why. A month that will end short says so under the counter.
- In a narrow window the prints form one column.

Clicking a print opens the objective. Its color spreads from the click until it fills the window, and shrinks back to the same spot when it closes. Proof is added there, and so are swapping and editing:

![An open objective on yellow: its drawing on the left, and two uploaded sounds, an optional note, and the Upload files, Complete, Swap and Edit buttons on the right](images/complete-mac.png)

- The accepted proof and the size limit are shown before choosing any files, and Complete stays off until there is proof.
- Each file has its own progress bar, then its waveform. When one fails, a message under it says why, with Retry if sending it again could help.
- Objectives that accept a link or a written note show a field for it.
- Going back to the week keeps files and text that were added, until the page is reloaded.

Completing an objective that wins the week floods the window with orange, starting from the button. The orange then shrinks into this week's square:

![This week screen after winning: the heading says This week is won, one Ableton shape is orange, the year is above the prints with this week's square filled in, and the completed print is faded, with an orange frame and a seal with a check](images/won-mac.png)

Opening a completed objective shows what was added to it, in the same way as the history:

![A completed objective open on its color: Completed this week, a note with an underlined link on a slip of cream paper, a waveform with a play button and its file name, Share and Edit note buttons side by side, and below a line a Let it rest button](images/completed-mac.png)

Its note can be edited in a dialog, here and in the history:

![Edit note dialog over the dimmed objective: the note in a large field, with Save and Cancel under it](images/edit-note-mac.png)

Under what was added are a [Share button](#sharing) and a way to set it down for a while. It opens a dialog with the length as two boxes, the day each one ends, and a note:

<img src="images/let-it-rest-iphone.png" width="320" alt="Let it rest dialog on an iPhone: the name Rain loop, 1 week chosen in yellow beside 2 weeks, each with its date, a note, and the Let it rest and Cancel buttons">

![The same dialog on the Mac, over the dimmed objective](images/let-it-rest-mac.png)

Resting songs are listed between the menu and the year. Each has a dot for every day, filled in once it has passed. The print is faded until the song is ready, and then it has its color and a black button:

![This week on the Mac with two resting songs under the prints: Rain loop is ready, with seven filled dots and a Have a listen button, and Late bootleg is back on January 26, with seven of fourteen dots filled](images/resting-mac.png)

<img src="images/resting-iphone.png" width="320" alt="The same two resting songs on an iPhone, with their buttons under the dots">

Opening one looks like an objective, with what can happen next under its sound:

<img src="images/rested-iphone.png" width="320" alt="Rain loop open on yellow: the words Your ears are fresh, a note on cream paper, a waveform, and the buttons Pick it back up, Rest it longer and Let it go">

While the week is open, a device that hasn't been asked about notifications has a section for the reminders in the same place. It is gone once they are on:

<img src="images/reminders-iphone.png" width="320" alt="This week on an iPhone, below the menu: Reminders, the line Get a nudge on Thursday and Sunday evening if the week is still open, a Turn on notifications button, and the year">

Changing the track opens a dialog. It lists the ones set aside, then asks for a name, the next step and whether it is an original:

![Change track dialog with one track to go back to, a name field, the four steps, original or remix, and three buttons](images/track-mac.png)

Swapping opens a dialog that lists only what fits:

![Swap dialog over the dimmed objective, listing objectives with their kind and a Keep it button](images/swap-mac.png)

## History, on the iPhone

<img src="images/history-iphone.png" width="320" alt="History on a narrow screen: a print with a record behind it, a waveform played halfway, and a player fixed above the tabs at the bottom">

- Each completed objective keeps its drawing. If it has sounds, a record sits behind the print, and slides out and spins while one plays.
- Audio proof appears as a waveform and plays in place. The waveform is also the slider.
- A note is on its own slip of paper, so it can't be mistaken for a label or a file name. Web addresses in it are underlined links. The slip is `off` on the page and `paper` on a print's color.
- The file name is above each waveform, also when there is only one.
- Share and Edit note, or Add a note, are side by side under what was added.
- The player stays within reach of a thumb while browsing.
- A missed week is an empty outline, stated plainly, with no warning color.

On the Mac:

![History on the Mac: prints and records on the left, titles and waveforms on the right, with the player across the bottom](images/history-mac.png)

Choosing a track above the weeks shows its versions, oldest step first, with a button that plays them in order:

![History filtered to Night Drive: its arrangement, then its mix, each with a waveform, under a Play every version in order button](images/track-history-mac.png)

The page ends with a way to keep a copy of everything. It is there only on the Mac:

![The bottom of History on the Mac: a line across the page, the heading Keep a copy, a sentence saying what is in it and how large it is, and a Download everything button](images/export-mac.png)

## Sharing

Every completed objective with a sound, picture or link has a Share button under its proof, in the history and on this week's menu. It opens a dialog that first says what friends will see, and makes the link only after a second button:

![Share dialog over the dimmed history: what a friend sees and what stays private, the link in a field, and the Copy link, Turn off link and Close buttons](images/share-mac.png)

A friend sees one page, with the same print, record and waveforms as the history, and no way into the rest of the app:

<img src="images/shared-iphone.png" width="320" alt="A shared achievement on an iPhone: a teal print of headphones with a record behind it, the title Recreate a sound from a reference track, its week, and a waveform with a play button">

The preview in Messages is the objective's drawing on its color. It has no words, because the title is shown under it:

<img src="../apps/web/public/share/art/metronome.png" width="320" alt="The preview picture for Start a new 8-bar idea: a cut-paper metronome on pink">

## Roadmap

![Roadmap on the Mac: the current stage is a large yellow sheet with the number 1, a drawing and two steps, one done. The four later stages are closed strips, each with a count of what is done](images/roadmap-mac.png)

- The stage I am in is a sheet of color with everything in it. Its drawing belongs to the next step.
- Every other stage is a strip that opens to show its steps. A finished stage has an orange shape beside its count.
- A step that has to wait says what for. Done steps have an orange shape, like the steps of a track.
- The Ableton objectives for any week are below the stages.
- Edit opens everything about an objective, with Remove beside it. Done steps can't be edited, because history keeps its wording.
- Add and Reorder are under each list. Reorder replaces the Edit buttons with arrows, which work with a thumb, a mouse and the keyboard, until the order is saved.
- After something is removed, a black line at the bottom of the window, above the tabs on a phone, offers to put it back. Later it can be found under "Removed", the last strip on the page, which is there only when it holds something.

![Edit objective dialog over the dimmed roadmap: a title, the stage it belongs to, the kind of work, two checkboxes, what it waits for, and Save, Cancel and Remove buttons](images/edit-objective-mac.png)

## Spin

![Spin page on the Mac under the heading Stuck? Spin. Two large sheets, Loop in yellow and Sound in olive, each with a paper wheel in twelve slices, the result in heavy type and an Edit lists button](images/spin-mac.png)

- Each spinner is a sheet of color with a wheel. The wheel turns while names go by under it, both slow down together, and the result appears when it stops.
- The slices have no names on them, because the lists are too long to read on a wheel.
- The main button says "Spin", then "Spin again". After the second spin it is gone, and a line says the result stands until tomorrow.
- A result from an earlier day has its date above it.

<img src="images/spin-iphone.png" width="240" alt="Spin page on an iPhone, with the Loop wheel on its yellow sheet and four tabs at the bottom">

Edit lists opens both lists as plain text:

![Edit loop lists dialog: two text fields, Genres with a tempo range on each line and Twists, with Save and Cancel](images/spin-lists-mac.png)

## On the iPhone

<img src="images/roadmap-iphone.png" width="320" alt="Roadmap on an iPhone: the current stage as a yellow sheet with Edit, Add and Reorder buttons, and four tabs at the bottom">
<img src="images/reorder-iphone.png" width="320" alt="Reordering a stage on an iPhone: an up and a down arrow beside each step, with Save order and Cancel buttons below">

The pages are tabs along the bottom of a narrow window, within reach of a thumb and clear of the iPhone's home indicator. Each has a small cut-paper shape: a print, a record, the stages and a wheel. The current one is orange and underlined. The player, and the offer to put back something removed, sit on top of the tabs. An open objective covers them. A window at least 640 pixels wide has the page names beside the app's name instead.

A phone or tablet shows everything, can complete objectives and can change the roadmap. On the weekly screen, buttons to swap, edit or choose a track are left out. The app decides by whether the device has a mouse or trackpad, so a narrow window on the Mac keeps its buttons.

<img src="images/complete-iphone.png" width="320" alt="Completing an objective on an iPhone: three uploaded photos in a list, a note field, and the buttons Add photos or files, Pick from Dropbox and Complete">

Where an objective accepts images, the upload button says "Add photos or files", because it opens the photo library too. The rest of the form is the same as on the Mac.

## Signed out

<img src="images/signed-out-iphone.png" width="320" alt="This week on an iPhone after the sign-in expired: the words You are signed out and a Sign in button above the week's heading, Ableton count and yearly squares">

Only the online version asks for a sign-in. When it runs out, a line with a Sign in button appears at the top of the page, above whatever was already there, and stays in view while the page scrolls. An open objective or dialog covers it until it closes, and shows its own message once something pressed in it is refused. A page that opens after that shows only the line.

## Navigation

```mermaid
flowchart LR
    W[This week, built] --- H[History, built]
    H --> X[Share a link, built]
    X --> Y[A friend's page, built]
    H --- R[Roadmap, built]
    R --- S[Spin, built]
    S --> L[Edit lists, built]
    W --> T[Current track, Mac only, built]
    W --> Z[Let it rest and Resting, built]
    H --> N[Edit note, built]
    W --> N
    W --> P[Attach proof, built]
    H --> D[Proof and player, built]
    R --> E[Add, edit, remove and reorder objectives, built]
```

## Visual language

| Token | Value | Use |
| --- | --- | --- |
| `paper` | `#ebe0cc` | Page background, dialogs, fields, and notes and playback position on a print |
| `ink` | `#17140f` | Text, outlines, main buttons, days a song has rested, the player and the tabs on a phone |
| `muted` | `#5c5344` | Secondary text on `paper` |
| `off` | `#d3c4a5` | Weeks and Ableton shapes not won, completed and resting prints, days still to rest, and notes on `paper` |
| `flame` | `#f0481e` | Weeks won, completed objectives, playback position on `paper`, current page |
| `ember` | `#d63a0f` | The orange word in a large heading, where `flame` is too light to read |
| `teal`, `marigold`, `pink`, `olive` | `#3f8fa3`, `#e9a820`, `#ef9bb5`, `#8c9636` | The prints. `marigold` also marks the chosen length of a rest |

The tokens are defined in [`styles.css`](../apps/web/src/styles.css), with Tailwind's own colors switched off so nothing else can be used. Only `ink` is dark enough to read on a print, so secondary text turns to `ink` there.

**Type:** Schibsted Grotesk, an open source typeface. Headings use its heaviest weight, set tight. Sentence case throughout.

**Drawings:** 14 cut-paper drawings, a record and a wheel, with ink speckles for shading. Every objective in the starter roadmap has one chosen for it in [`prints.ts`](../apps/api/src/prints.ts). Each step of a track has one too. Any other objective added later gets the one for its kind. Prints shown together get different colors, until all four are used.

The drawings are made by [`draw-prints.ts`](../scripts/draw-prints.ts). Change them there and run `npm run prints`, instead of editing `prints.svg`. The same command makes the preview pictures for shared links.

<img src="../apps/web/public/mark-180.png" width="90" alt="The app's icon: a number 1 cut out of a six-sided piece of orange paper, with ink speckles and a black shadow, on cream">

**Logo:** a number 1 cut out of one piece of orange paper, for the one thing to do this week. The same script draws it for the Home Screen, the Dock and beside the name, where it has no speckles. The browser tab has a flat version in [`index.html`](../apps/web/index.html). An iPhone keeps the icon it had when the app was added, so a new one shows only after [adding the app again](going-online.md#6-install-it-on-the-iphone).

**Motion:**

| When | What moves |
| --- | --- |
| The week opens | The prints are dealt in from the right |
| The mouse is over a print | It tilts toward the pointer. It follows on a spring that never overshoots, and glides back when the mouse leaves |
| Scrolling in a narrow window | Prints curve away at the top and bottom, in browsers with scroll-driven animations |
| An objective opens or closes | A circle of its color grows from the click, or shrinks back |
| A week is won | The orange flood. This is the biggest one, and only a win gets it |
| A sound plays | Its record slides out and spins |
| I spin for an idea | The wheel turns about four times and slows to a stop, while names go by |

## Components

Dialogs, menus, forms and other standard parts come from shadcn/ui, restyled with these tokens. The prints, objective page, year, timeline and player are built for this app.

## Accessibility

- Text meets WCAG AA contrast.
- Every action works from the keyboard, with a visible focus outline.
- An open objective works as a dialog: the week behind it can't be reached, Escape closes it, and the focus returns to its print.
- The drawings are decoration, so screen readers skip them.
- Shapes and squares always have a text equivalent, so color is never the only signal.
- Touch targets are at least 44 by 44 points, except links inside a note, which are as tall as their line so that neighbors don't overlap.
- With reduced motion on, nothing in the table above moves. Objectives open and close at once, and a spin shows its result right away.

## Updating the images

`npm run screenshots` takes all of them, with sample data. The first mockups, from before this look, are kept in [`images/source/mockups.html`](images/source/mockups.html).
