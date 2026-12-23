# Features

> **Status:** planned. Each section will link to its tests once it is built.

## The weekly loop

```mermaid
flowchart TD
    A[Monday: menu of 3 to 5 objectives] --> B[Work on one]
    B --> C[Attach proof on the Mac]
    C --> D[Complete the objective]
    D --> E{Can it win this week?}
    E -- Yes --> F[Week won]
    E -- No --> G[Recorded, week stays open]
    G --> B
    F --> H[Review and listen on the iPhone]
```

One eligible completion wins the week. Later completions are recorded but not required.

## Week status

```mermaid
stateDiagram-v2
    [*] --> Open: Monday
    Open --> Won: Eligible objective completed with proof
    Open --> Missed: Week ends
    Won --> [*]
    Missed --> [*]
```

A missed week is shown plainly. It has no penalty and does not affect the next week.

## The Ableton minimum

At least two weeks in each calendar month must be won with an objective done in Ableton. A week belongs to the month that contains its Thursday.

```mermaid
flowchart TD
    A[Build this week's menu] --> B{Two Ableton weeks<br/>already won this month?}
    B -- Yes --> M[Mixed menu, anything can win]
    B -- No --> C{How do the weeks left compare<br/>with Ableton weeks needed?}
    C -- More weeks left --> M
    C -- Equal --> O[Ableton-only menu, only Ableton can win]
    C -- Fewer weeks left --> S[Mixed menu, anything can win<br/>Month shown as short]
```

"Weeks left" includes the current week.

**Example:** January 2027 has four weeks. If neither of the first two was won in Ableton, two weeks remain and two are needed, so the third week is Ableton-only.

## Menu

| Always included | When |
| --- | --- |
| An Ableton objective | Every week |
| A tiny objective, 20 minutes or less | Every week |
| A release setup objective | While any remain, except in Ableton-only weeks |

One objective can fill two roles, such as a tiny Ableton objective. Any item can be swapped or edited.

## Proof

| Type | Example | On the iPhone |
| --- | --- | --- |
| MP3, M4A or WAV | A sketch, or several sounds from one session | Plays in place |
| ZIP | Presets, racks or samples | Contents listed |
| PNG, JPG or PDF | A screenshot of a new account | Shown inline |
| Link | A published track | Opens |
| Text note | Only where the objective allows it | Shown |

- Proof can be picked from Dropbox or uploaded from the Mac.
- Several files can be uploaded together. They appear as one set.
- Each uploaded file can be up to 90 MB. Larger files go through the Dropbox picker.
- The app checks that proof exists and is an accepted type. It does not judge the work.

## Reminders

| When | Condition | Message |
| --- | --- | --- |
| Thursday | Week still open | A nudge with this week's menu |
| Sunday | Week still open | Suggests a tiny objective that can win the week |

If a Claude Duet routine covers this reliably, it may replace these notifications.

## Asking Claude

Through the [Claude connector](claude-connector.md), Claude can describe the week, suggest what fits the time I have, swap a menu item or save a new objective. It can't complete an objective.

## What each device can do

| | Mac | iPhone |
| --- | :---: | :---: |
| See this week, history and roadmap | Yes | Yes |
| Play audio and view proof | Yes | Yes |
| Attach proof and complete objectives | Yes | No |
| Edit the menu and roadmap | Yes | No |
