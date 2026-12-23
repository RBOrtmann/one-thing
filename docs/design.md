# Design

> **Status:** proposed. These are mockups with sample data. Replace them with screenshots as screens are built.

The app should feel like a piece of studio hardware: dark, calm and quick to read. Color works like an indicator lamp, so it appears only when it means something.

## This week, on the Mac

![This week screen: a question, four objectives with the first one open to show proof buttons, an Ableton counter, and 52 weekly pads](images/this-week-mac.png)

- The question comes first, and the menu answers it.
- Opening an objective reveals its proof options in place.
- The two lamps show progress toward the monthly Ableton minimum.
- The year is a row of pads, like a step sequencer. A lit pad is a week won.

## History, on the iPhone

<img src="images/history-iphone.png" width="320" alt="History screen: a list of weeks with playable waveforms, one missed week, and a player fixed at the bottom">

- Audio proof appears as a waveform and plays in place.
- The player stays within reach of a thumb while browsing.
- A missed week is stated plainly, with no warning color.
- There are no upload, edit or complete controls.

## Navigation

```mermaid
flowchart LR
    W[This week] --- H[History]
    H --- R[Roadmap]
    W --> P[Attach proof, Mac only]
    H --> D[Week detail and player]
    R --> E[Edit objectives, Mac only]
```

## Visual language

| Token | Value | Use |
| --- | --- | --- |
| `chassis` | `#16191a` | Page background |
| `panel` | `#1f2324` | The open objective, and the player |
| `line` | `#363c3d` | Dividers |
| `ink` | `#ece9e2` | Main text |
| `muted` | `#a3a9a6` | Secondary text |
| `lamp` | `#ff6f4f` | Weeks won, playback position, current page |
| `off` | `#2c3233` | Unlit lamps and pads |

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

## Updating the mockups

Edit [`images/source/mockups.html`](images/source/mockups.html), then capture `#mac` at 1280 × 860 and `#phone` at 390 × 844, both at 2x scale. Install Barlow first, or the page falls back to another font.
