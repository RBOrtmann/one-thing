# Design

> **Status:** the weekly screen is built, and its images are screenshots with sample data. History is still a mockup.

The app should feel like a piece of studio hardware: dark, calm and quick to read. Color works like an indicator lamp, so it appears only when it means something.

## This week, on the Mac

![This week screen: a question, four objectives with the first one open to show Swap and Edit buttons, an Ableton counter, and 52 weekly pads](images/this-week-mac.png)

- The question comes first, and the menu answers it.
- Opening an objective reveals what I can do with it in place: attach proof and complete it, swap it, or edit it.
- The two lamps show progress toward the monthly Ableton minimum.
- The year is a row of pads, like a step sequencer. A lit pad is a week won.
- In an Ableton-only week, a line above the menu explains why. A month that will end short says so under the lamps.

Proof is added in place. The accepted files and the size limit are shown before choosing any, and Complete stays off until there is proof:

![An open objective with two uploaded sounds, an optional note, and the Complete, Swap and Edit buttons](images/complete-mac.png)

- Each file has its own progress bar. When one fails, a message under it says why, with Retry if sending it again could help.
- Objectives that accept a link or a written note show a field for it instead of, or next to, the upload button.

Completing an objective that wins the week lights its pad once, and the heading says so:

![This week screen after winning: the heading says This week is won, one Ableton lamp is lit, and so is this week's pad](images/won-mac.png)

Swapping opens a dialog that lists only what fits:

![Swap dialog over the dimmed weekly screen, listing objectives with their kind and a Keep it button](images/swap-mac.png)

## History, on the iPhone

<img src="images/history-iphone.png" width="320" alt="History screen: a list of weeks with playable waveforms, one missed week, and a player fixed at the bottom">

- Audio proof appears as a waveform and plays in place.
- The player stays within reach of a thumb while browsing.
- A missed week is stated plainly, with no warning color.
- There are no upload, edit or complete controls.

## Navigation

```mermaid
flowchart LR
    W[This week, built] --- H[History]
    H --- R[Roadmap]
    W --> P[Attach proof, Mac only, built]
    H --> D[Week detail and player]
    R --> E[Edit objectives, Mac only]
```

## Visual language

| Token | Value | Use |
| --- | --- | --- |
| `chassis` | `#16191a` | Page background |
| `panel` | `#1f2324` | The open objective, and the player |
| `line` | `#363c3d` | Dividers |
| `edge` | `#707a7b` | Outlines of buttons, fields and unlit lamps. At least 3:1 against `panel` |
| `ink` | `#ece9e2` | Main text |
| `muted` | `#a3a9a6` | Secondary text |
| `lamp` | `#ff6f4f` | Weeks won, playback position, current page |
| `off` | `#2c3233` | Unlit lamps and pads |

The tokens are defined in [`styles.css`](../apps/web/src/styles.css), with Tailwind's own colors switched off so nothing else can be used.

**Type:** Barlow, an open source typeface with the plain character of equipment labels. Sentence case throughout.

**Motion:** winning a week lights its pad once. Nothing else animates for decoration.

## Components

Dialogs, menus, forms and other standard parts come from shadcn/ui, restyled with these tokens. The week menu, pads, timeline and player are built for this app.

## Accessibility

- Text meets WCAG AA contrast.
- Every action works from the keyboard, with a visible focus outline.
- Lamps and pads always have a text equivalent, so color is never the only signal.
- Touch targets are at least 44 by 44 points.
- Reduced motion settings are respected.

## Updating the images

`npm run screenshots` takes the pictures of built screens. For the history mockup, edit [`images/source/mockups.html`](images/source/mockups.html), then capture `#phone` at 390 × 844 at 2x scale. Install Barlow first, or the page falls back to another font.
