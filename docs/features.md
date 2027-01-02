# Features

> **Status:** the rules for weeks, menus and the Ableton minimum are built and tested in [`packages/domain`](../packages/domain/test), and so are saving, swapping and the starter roadmap. The weekly screen, following a track, the release status, uploading proof, completing an objective, history with playback, the roadmap page and the phone view are built and online. So are picking from Dropbox and completing on the phone. Editing the roadmap and the two spinners are built, on both devices. Downloading a copy of everything is built, on the Mac. Letting a song rest is built, and its notifications wait for [a key](going-online.md#9-turn-on-notifications). The weekly reminders are still planned.

## The weekly loop

```mermaid
flowchart TD
    A[Monday: menu of 3 to 5 objectives] --> B[Work on one]
    B --> C[Attach proof]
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

The week starts the first time the app is opened in it. A week that passes without being opened is missed too, but weeks from before the first use are not. A missed week is shown plainly. It has no penalty and does not affect the next week.

## The Ableton minimum

At least two weeks in each calendar month must be won and include an objective done in Ableton. It doesn't have to be the one that won the week, so a setup task on Monday and a sketch on Wednesday still make an Ableton week. A week belongs to the month that contains its Thursday.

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

The kind of week is settled by the weeks before it, so it never changes partway through. In an Ableton-only week, setup tasks leave the menu but can still be completed. They are listed under the menu, and leave that list once recorded, without winning the week.

Tests: [the minimum](../packages/domain/test/ableton-minimum.test.ts), [week boundaries](../packages/domain/test/calendar.test.ts), [winning and missing a week](../packages/domain/test/week.test.ts).

## The current track

Winning weeks isn't the same as releasing music, so I name the track I'm finishing. Its next step is then on every menu that allows it until the track is out.

```mermaid
stateDiagram-v2
    [*] --> Current: Named, from the step it has reached
    Current --> SetAside: Another becomes current, or set aside
    SetAside --> Current: Picked up where it was
    Current --> Released: Published, with a public link
    Released --> [*]
```

- The steps are arrange, mix, master and publish. A track can start at any of them, so an old project can start at mix.
- Only one track is current. The steps of tracks that were set aside aren't offered, and can't be swapped in.
- Naming or changing a track updates this week's menu at once. Its step replaces the previous track's step or the same work from the roadmap. Otherwise it joins the menu if there is room, or replaces an objective if there isn't. If the step that leaves was the menu's only Ableton work, another Ableton objective comes in. When most of the menu is already completed and nothing left on it can be spared, the step waits for next week's menu. A step completed this week stays.
- **The roadmap moves too.** A step of an original also finishes the matching step in the current roadmap stage, and any earlier matching ones. "Publish" finishes "Publish the short original on SoundCloud", for example. The open objective lists what else it finishes. A remix or bootleg finishes nothing on the roadmap. The streaming release still asks for "Start a new original" first, because that one is about using sounds I may release.
- Publishing isn't Ableton work, so in an Ableton-only week the menu leaves it out, and it waits for the next week that allows it.
- Renaming a track rewords its remaining steps, except any I have reworded myself.

Tests: [steps and the menu](../packages/domain/test/track.test.ts), [starting, finishing and choosing](../packages/adapters/test/track.test.ts), [on the screen](../tests/e2e/track.spec.ts).

## Letting a song rest

> **Status:** built and tested here, with a stand-in for Apple's push service. The online version has [a key](going-online.md#9-turn-on-notifications), but notifications haven't been tried on a real iPhone or Mac yet.

Some songs are easier to judge after time away. I can set one down for a week or two, and get a nudge when it is time to listen with fresh ears.

```mermaid
stateDiagram-v2
    [*] --> Resting: Let it rest, for 1 or 2 weeks
    Resting --> Ready: The day it is back
    Ready --> Resting: Rest it longer
    Ready --> [*]: Pick it back up, or let it go
    Resting --> [*]: Pick it back up early, or let it go
```

- **Let it rest** is on an objective completed this week, if it has a sound, on both devices. It is gone once its track is released. On the Mac, it is also in the menu on the track I'm finishing.
- What I made for a track rests that whole track. The track is set aside, so its next step leaves the menu. Anything else is a sketch, and gets a name first. The app suggests the name of its sound file.
- I can write a note for myself, up to 5,000 characters.
- **Resting**, under the weekly menu, lists every resting song with a light for each day. The ones that are ready come first. A song stays there until I decide, however long that takes.
- Opening one shows my note and the latest sounds, ready to play. It can be opened before it is ready, too.
- **Pick it back up** makes it the track I'm finishing, and sets aside the one I was on. This works on the iPhone as well. A sketch becomes a new track, so the app asks what it needs next and whether it is an original.
- **Rest it longer** starts again from today, for 1 or 2 weeks, with the same note or a new one.
- **Let it go** only ends the rest, and its note goes with it. The track stays set aside, and everything I made stays in History.
- Going back to a resting track with **Change track** ends its rest. A resting track has to be picked up before it can be released.

**The nudge** comes at 6 PM in my time zone on the day the song is ready, on every device that allows notifications. Pressing it opens the song. If I was in the middle of adding or changing something, the app asks first, because that would be lost.

- The browser asks for permission the first time I let a song rest. A device that hasn't been asked has a **Turn on notifications** button under Resting.
- Each song is announced once. If no device can be reached, the app tries again every hour until 9 PM, then the next evening.
- An iPhone shows notifications only from the app on the Home Screen, from iOS 16.4 on.
- The version on one computer has the Resting list, but sends nothing.

Tests: [resting and the nudge](../packages/adapters/test/rest.test.ts), [time and addresses](../packages/domain/test/nudges.test.ts), [the message itself](../packages/adapters/test/web-push.test.ts), [the hourly check online](../apps/api/test/worker.test.ts), [on the screen](../tests/e2e/rest.spec.ts).

## Releases

Under the menu, the weekly screen shows:

- **This month's SoundCloud post:** whether a publish objective was completed with a `soundcloud.com` link. It counts in the month its week belongs to, like an Ableton week. The starting target is one a month.
- **The last release:** its track's title, the day it was recorded, and its link, on whatever site it is.

Completing a publish objective is what counts. A link that proves a setup task doesn't. The target of one streaming release a quarter isn't tracked yet.

Tests: [releases](../packages/domain/test/track.test.ts).

## Menu

| Always included | When |
| --- | --- |
| An Ableton objective | Every week |
| A tiny objective, 20 minutes or less | Every week |
| A release setup objective | While any remain, except in Ableton-only weeks |

One objective can fill two roles, such as a tiny Ableton objective. Any item can be swapped or edited. A swap has to keep the menu within these rules. An edit changes the objective everywhere, and objectives already completed keep the wording they had, on this week's menu too.

The proposed menu has four items when it can:

1. The current track's next step. Without one, an Ableton objective that isn't tied to a stage, usually a repeatable one
2. The next one-time step in the current roadmap stage that the current track won't finish, or another Ableton objective
3. A tiny objective, from Ableton if possible
4. A setup objective, from the earliest stage that has one. Optional ones take turns with it

Whatever was offered longest ago comes first, so the menu rotates. Something you swapped out counts as offered. Work from later stages is held back unless there is too little else to offer. An objective to publish something is normally proposed only as part of a stage, but any available objective can be swapped in. An objective waits until its prerequisites are done.

On the weekly screen, open an objective to swap or edit it. The swap list shows only objectives that keep the menu valid. An objective completed this week can't be swapped out.

Tests: [menus](../packages/domain/test/menu.test.ts), [the weekly screen](../tests/e2e/this-week.spec.ts).

## Starter roadmap

The first start loads the five stages and the repeatable objectives from `SPEC.md`. It assumes an artist name, a SoundCloud profile and an email account for music, and loads those as done without crediting a week. The wording is general, so anyone can start from it. To make an objective personal, edit it in the app. Loading happens once, so later edits are kept. When the app starts, a roadmap loaded before the SoundCloud stage moved to the front is put in the new order. Its titles, progress and history stay as they are.

Publishing something small on SoundCloud is the first stage, ahead of the setup tasks, because the profile is assumed to exist and a first post needs none of them. Finishing one objective a week, and always taking the roadmap step, gets the first post out in the second week. An Ableton-only week can delay it, because posting isn't an Ableton objective.

The spec doesn't say which proof each setup task takes, so I chose:

| Kind of task | Accepted proof |
| --- | --- |
| Research, written lists, and picking colors or a direction | An image or PDF, or a text note |
| Public profiles and handles | An image or PDF, or a link |
| Accounts, forms and submissions | An image or PDF |
| A logo or cover art | An image or PDF |
| Sets of photos or profile images | Images or PDFs, or a ZIP |
| Ableton work | Audio, plus a ZIP for sounds and patches |
| Publishing | A link |

The Roadmap page shows all of it. The current stage is the first one with a required step left. A step waits until everything it depends on is done, and says what that is.

### Editing it

The Roadmap page can change everything in it except the stages themselves, on the Mac and on the phone.

- **Add** puts an objective at the end of a stage, or of the Ableton ones for any week. I choose its title, the kind of work, what proves it, whether it takes 20 minutes or less, whether it is optional, and what it waits for. Work for any week is always Ableton work and is never used up. Publishing always takes a link.
- **Edit** changes any of that, and can move the objective to another stage. Anything already completed keeps its old wording. What is done can't be edited or removed.
- **Reorder** moves the objectives of one stage up and down. The order decides what is offered first among those offered equally long ago.
- **Remove** takes an objective off the roadmap. What waited for it no longer does. It is kept under "Removed" at the bottom, and can be put back where it was. History keeps everything completed with it.
- A new objective isn't added to this week's menu. It can be swapped in, and later menus may offer it.
- If an objective on this week's menu is removed, has to wait, or no longer fits the menu rules, something else takes its place, of the same kind if possible. If it filled two roles that no single objective can, two come in, and on a full menu one other open objective makes room for them. The current track's step never does. One completed this week stays on the menu.
- Every week needs something to offer. So at least three Ableton objectives for any week have to remain, one of them tiny, and the app refuses a change that would leave fewer.
- Objectives can't wait for each other in a circle.
- The steps of a track aren't on this page, because they come from the track.

Tests: [the editing rules](../packages/adapters/test/edit-roadmap.test.ts).

Tests: [the starter roadmap](../packages/adapters/test/seed.test.ts), [what the page shows](../packages/domain/test/roadmap.test.ts), [the page](../tests/e2e/roadmap.spec.ts), [starting, swapping and editing a week](../packages/adapters/test/this-week.test.ts).

## Proof

| Type | Example | On the iPhone |
| --- | --- | --- |
| MP3, M4A or WAV | A sketch, or several sounds from one session | Plays in place |
| ZIP | Presets, racks or samples | Contents listed |
| PNG, JPG or PDF | A screenshot of a new account | Shown inline |
| Link | A published track | Opens |
| Text note | Only where the objective allows it | Shown |

- Proof can be added on the Mac and the iPhone. The iPhone's photo library is offered where an objective accepts images. Safari turns iPhone photos into JPGs on the way.
- Online, files can also be picked from Dropbox, several at once. The app keeps its own copy, so moving or deleting the original changes nothing. The version for one computer has no Dropbox, so the button isn't there.
- Several files can be added together. They are kept as one set. Three are sent at a time. Each shows its own progress, and one that fails can be retried without sending the others again.
- Each uploaded file can be up to 90 MB (90,000,000 bytes). A file picked from Dropbox can be up to 150 MB.
- A file has to be what its name says. A text file renamed to `.mp3` is refused, and so is a ZIP that can't be opened or has nothing in it.
- A link has to be a full web address, starting with `https://` or `http://`. A note can be up to 5,000 characters.
- A ZIP's list leaves out folders and the hidden files macOS adds.
- The app checks that proof exists and is an accepted type. It does not judge the work.

Tests: [accepted files](../packages/domain/test/files.test.ts), [uploading, completing and history](../packages/adapters/test/proof.test.ts), [sending and playing files](../apps/api/test/proof.test.ts), [the upload form](../tests/e2e/proof.spec.ts), [picking from Dropbox and completing on a phone](../tests/e2e/pick.spec.ts). Those use a stand-in for Dropbox. With the real one, I picked a sound and completed an objective on an iPhone on December 24, 2026. Dropbox opened in a browser tab inside the app and handed the file back. Picking on the Mac hasn't been tried with the real one yet.

## History

History lists every week, newest first, with what was completed and its proof. The current week appears once something in it is completed.

- Within a week, the objective completed last comes first.
- Weeks from an earlier year show the year.
- A week with nothing in it says "Nothing this week". A week with only setup tasks that couldn't win it says "not won" next to its dates.
- Sounds play in place, one at a time. Tapping or dragging along the waveform, or pressing the arrow keys, moves through the sound. An arrow key moves 5 seconds. Scrolling the page with a thumb that starts on a waveform doesn't.
- Every sound shows its file name. On a page shared with friends, a single sound shows it only in the player. Several sounds from one session are listed together, and each one plays.
- Once a track has a completed step, its name appears above the weeks. Choosing it shows only that track, from its first step to its last, and can play every version in order. Starting any other sound stops the sequence.
- The player at the bottom keeps the current sound within reach while scrolling. It stops when I leave the page.
- A ZIP lists its contents and can be downloaded. Images are shown, and PDFs and links open.
- A web address in a note is a link, if it starts with `https://` or `http://`. It opens in a new tab.
- **Edit note**, under a completed objective, changes what I wrote, however long ago that was. Without a note, it says **Add a note**. Saving it empty removes the note, unless the note is the only proof. Nothing else about a completed objective can be changed.
- If the note was changed on another device after this page loaded, saving is refused, so neither version is lost.
- An objective completed this week shows the same note and proof when I open it on the weekly screen, and its note can be edited there too. Its sounds play there too, and stop when I close it. If a track's step finished it, the proof is with that step.
- The waveform is measured in the browser when the file is uploaded. On a phone, sounds over 40 MB aren't measured, to save memory. A sound without a waveform still plays, over a flat line.

Tests: [editing a note](../packages/domain/test/notes.test.ts), [history and playback](../tests/e2e/history.spec.ts), including a sound uploaded on a Mac-sized screen and played on an iPhone-sized one, and [a completed objective](../tests/e2e/this-week.spec.ts).

## Sharing with friends

> **Status:** built and tested here. Online, links open for friends once [their address is made public](going-online.md#8-let-friends-open-shared-links).

**Share**, under a completed objective on This Week or in History, makes a link to send to friends. It is there on the Mac and the iPhone.

- Messages shows a preview: the drawing of the objective, with its title under it.
- A friend opens the link without signing in. They see the objective, its week, and its pictures and links, and can play its sounds, under their file names.
- Notes, PDFs and ZIPs are never shown, and the page doesn't mention them. An objective with nothing else has no Share button.
- Photos are sent without their details, such as where they were taken. Anything a camera adds after the picture is blanked too. That covers JPGs, which is what an iPhone's photos arrive as. A PNG is sent as it is.
- The link is long and random, so it can't be guessed. Whoever has it can open it, pass it on, and save what it plays. Search engines are asked to leave it out.
- **Shared** opens the link again, to send, copy or turn off. A link that is turned off never works again, and sharing the same objective later makes a new one. A preview that was already sent stays in the conversation, because Messages keeps its own copy.
- **Send** opens the iPhone's or Mac's own share sheet, in browsers that have one.
- The version on one computer makes links too, but they open only there, and it says so.

Tests: [what a friend may see](../packages/domain/test/share.test.ts), [the page, its preview and its files](../apps/api/test/share.test.ts), [photo details](../packages/adapters/test/photo-details.test.ts), [nothing else opens](../apps/api/test/worker.test.ts), [on the screen](../tests/e2e/share.spec.ts).

## Keeping a copy

On the Mac, "Keep a copy" at the bottom of History downloads everything as a TAR file, which macOS opens with a double-click.

- `proof` holds every proof file under its own name, in a folder for its week, such as `proof/2027-W01/Loop.wav`. If a week has two files with the same name, the second gets a number.
- `data.json` holds the weeks, completions, notes, links, roadmap, tracks, resting songs and spinners, as text any program can read. A spinner is in it once I have spun it or edited its lists. Its list of files says which one belongs to which ID.
- A download holds up to 40 proof files. With more, there are several downloads, and each has the whole `data.json`. The full ones stay the same as I add proof, so later I only need the last one and any new ones.
- Files I uploaded without completing anything aren't in it, and neither are links for friends or the devices that get notifications.
- If a file is gone from the storage, the rest still downloads, and `missing.txt` names it.
- It is a copy to keep, not a backup the app can read back in.

An iPhone leaves it out.

Tests: [what is in it](../packages/domain/test/export.test.ts), [the file](../packages/adapters/test/tar.test.ts), [downloading it](../apps/api/test/proof.test.ts), [on the screen](../tests/e2e/history.spec.ts).

## Spinners

The Spin page chooses something to make when I have no idea where to start.

| Spinner | It picks | Example |
| --- | --- | --- |
| Loop | A genre, a tempo from its range, and a twist, for 8 bars | UK garage, 132 BPM, no hi-hats |
| Sound | A sound and a limit | Reese bass, one oscillator |

- Each can be spun twice a day. The second spin never repeats the genre, sound, twist or limit of the first. After that, the result stands until midnight in my time zone.
- The first spin of a day doesn't repeat the last one either. An earlier day's result stays on the page, with its date, until I spin again. Older ones aren't kept.
- Both devices show the same result, because it is saved.
- **Edit lists** changes the genres, sounds, twists and limits as plain text, one per line. A comma and a tempo can end a line, as in `UK garage, 130-134` or `House, 124`. A genre without one comes up without a tempo.
- If the lists changed on another device while I was editing, saving is refused, so neither change is lost without a word.
- Blank lines and repeats are left out, whatever their capitals. Each list needs at least 2 lines and can have 200, of up to 80 characters each, tempo included. A tempo has to be between 40 and 300.
- Until I edit a spinner's lists, it uses [the app's own](../packages/domain/src/starter-spinners.ts). They lean toward where rap, pop and electronic music meet. The tempos are common ones, not rules.
- A spin isn't an objective and wins nothing by itself. What comes of it can be proof for an Ableton objective.

Tests: [the rules](../packages/domain/test/spinners.test.ts), [the page](../tests/e2e/spin.spec.ts).

## Weekly reminders

> **Status:** built and tested here, with a stand-in for Apple's push service. No reminder has reached a real iPhone or Mac yet.

| When | Condition | Message |
| --- | --- | --- |
| Thursday, 6 PM | Week still open | What is left on this week's menu |
| Sunday, 6 PM | Week still open | Suggests a tiny objective that can win the week |

- They go to every device that allows notifications, in my time zone. Pressing one opens this week.
- They name only what can still win. If the menu has no tiny objective left, Sunday suggests another one. A title of more than 120 characters is cut short.
- Each comes once. If no device can be reached, the app tries again every hour until 9 PM that day. A device that is off or asleep can still get Thursday's within a day, but never gets Sunday's after its week is over.
- If I haven't opened the app that week, the reminder starts the week, the same as opening it does.
- While the week is open, a device that hasn't been asked has a **Turn on notifications** button under Reminders, below the menu. With songs resting, that button is under Resting instead. It turns on [the nudge for resting songs](#letting-a-song-rest) too, because both use the same permission.
- An iPhone shows them only from the app on the Home Screen, from iOS 16.4 on.
- The version on one computer sends nothing.

Tests: [when they come and what they say](../packages/adapters/test/reminders.test.ts), [the hourly check online](../apps/api/test/worker.test.ts), [on the screen](../tests/e2e/rest.spec.ts).

## Asking Claude

Through the [Claude connector](claude-connector.md), Claude can describe the week, look back at my history, read the roadmap and suggest what fits the time I have. Swapping a menu item and saving a new objective are planned. It can't complete an objective.

## What each device can do

| | Mac | iPhone |
| --- | :---: | :---: |
| See this week, history and roadmap | Yes | Yes |
| Play audio and view proof | Yes | Yes |
| Attach proof and complete objectives | Yes | Yes |
| Name, change or rename a track | Yes | No |
| Let a finished objective rest, and decide what happens to it | Yes | Yes |
| Edit the roadmap | Yes | Yes |
| Edit the note on a completed objective | Yes | Yes |
| Share a completed objective | Yes | Yes |
| Spin for an idea and edit the lists | Yes | Yes |
| Swap or edit from the weekly menu | Yes | No |
| Download a copy of everything | Yes | No |

Online, the app asks me to sign in. Once that runs out, the next thing the app tries, such as opening a page or playing a sound, shows "You are signed out" with a button to sign in again. What was already on the page stays. An open objective or dialog covers that line until it closes. Pressing something in it that needs the server shows "You are signed out. Reload the page to sign in." there. Signing in reloads the page, so files that were being added have to be added again. Tests: [an expired sign-in](../tests/e2e/signed-out.spec.ts).

The app leaves these controls out on a device without a mouse or trackpad. That keeps the phone simple. It isn't a security measure, because whoever signs in is me either way.
