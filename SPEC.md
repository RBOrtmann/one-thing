# One Thing (working title)

A personal app that gets me from "producer with unfinished projects" to "artist who releases music consistently," by asking for one proven piece of progress every week.

## The rule

Each week offers a short menu of objectives. Completing **one**, with proof, wins the week. Extra completions are recorded but never required.

**Ableton minimum:** at least two weeks in every calendar month must be won with an objective done in Ableton. A sketch, a sound design session or a rough idea all count.

- A week belongs to the month that contains its Thursday.
- A won week counts if any objective completed in it was done in Ableton, whichever one won it.
- The app shows progress toward the minimum, such as "1 of 2 Ableton weeks this month."
- When the open and remaining weeks in the month equal the Ableton weeks still needed, the menu offers only Ableton objectives. Setup tasks can still be completed then, but they don't win the week.
- If the minimum is already out of reach, keep offering Ableton objectives and let any objective win the week. Show the month plainly as short. Nothing carries over.
- Working on this app never counts as an objective.

**One track at a time:** I name the track I'm finishing, and the menu offers its next step until it is out: arrange, mix, master, publish. Winning weeks with new ideas is fine, but finishing is what gets music released.

- A track starts at the step it has reached, so an unfinished project can start at mix.
- Only one track is current. Others can be set aside and picked up again where they were.
- Publishing needs a public link, and marks the track as released.
- A step of an original also finishes the matching roadmap step in the current stage, such as "Make a short original". The objective says so before I complete it. A remix or bootleg never does.
- Publishing isn't done in Ableton, so it waits while a week is Ableton-only.

**Fresh ears:** I can set a song down for one or two weeks, and be told when it is time to come back to it.

- What I made has to have a sound to come back to. The track I'm finishing can rest at any time, on the Mac, and leaves the menu while it does.
- A sketch gets a name when it is set down. Either can carry a note for later.
- At 6 PM on the day it is ready, the app sends a notification. The song is then listed as ready until I decide.
- I can pick it back up, which makes it the track I'm finishing, rest it longer, or let it go. Letting it go only ends the rest.

## User

Just me for now. No sign-up, billing or multi-user UI in v1. Keep the boundaries clean enough to add them later.

## Surfaces

| Surface | What it does |
| --- | --- |
| Mac (M3 Pro) | Everything: choose the week's menu, upload proof, complete objectives, edit the roadmap, spin for an idea |
| iPhone | See this week, browse history, view images, play audio, complete objectives with proof, edit the roadmap and spin for an idea. Swapping, editing from the weekly menu and tracks stay on the Mac, except that a resting song can be picked up on either |

One responsive web app serves both. It is installed to the Mac Dock and the iPhone Home Screen.

## Core flow

1. On Monday the app proposes a menu of 3 to 5 objectives. I can swap or edit any of them. An edit changes the objective everywhere, and objectives already completed keep the wording they had.
2. The menu always has at least one **Ableton** objective, one **release setup** objective while any remain (except in Ableton-only weeks), and one **tiny** objective that takes 20 minutes or less. With a current track, its next step takes the place of an anytime Ableton objective.
3. On the Mac or the iPhone, I attach proof, and can add a note:
   - **Pick from Dropbox**, for renders that are already there
   - **Upload files**, for a ZIP or several audio files at once, such as the sounds from a sound design session. On the iPhone, this also offers the photo library, for several photos at once
   - **Paste a link or write a note**, where the objective accepts one

   Attaching proof is what allows an objective to be completed.
4. The week is marked won. History shows the weeks and their proof.
5. If the week is still open on Thursday at 6 PM, I get a reminder. If it is still open on Sunday at 6 PM, I get one more that suggests a tiny objective that can win that week.

From this week's menu or the history, I can share an achievement with friends. The app makes a link to send in Messages, with a picture and the objective as its preview. A friend opens it without signing in, sees the objective, its week, its pictures and links, and plays its sounds. Notes, PDFs and ZIPs stay private. I can turn a link off, and it never works again.

I can add, change or remove the note on anything I completed, at any time, on both devices. The rest of a completion stays as it was. A note that is the only proof can be changed but not removed.

A missed week is shown plainly and carries no penalty. The next week starts fresh.

## Spinners

For days when I have no idea what to make, the Spin page chooses for me.

- **Loop:** a genre, a tempo that suits it and a twist, for an 8-bar loop
- **Sound:** a sound and a limit, for a sound design session

Each one can be spun twice a day, so spinning doesn't become a way to put off making music. The second spin always brings something else, and then it stands until tomorrow. I can edit every list, on both devices. A spin is only a suggestion: it isn't an objective and doesn't win anything. What I make from it can be proof for an Ableton objective, like any other sound.

## Proof

| Type | Use it for | Handling |
| --- | --- | --- |
| MP3, M4A or WAV bounce | Sketches, ideas, remixes, finished tracks | Store and play as uploaded |
| ZIP | Saved presets, racks or samples from a sound design session | Store, list the contents, allow download on the Mac |
| PNG, JPG, PDF | Release setup | Store and show inline |
| Link | A published release, such as a SoundCloud or Spotify page | Store and open |
| Text note | Only objectives that say so | Store and show |

- Ableton project files are not required or parsed.
- Prefer MP3 for bounces, because it loads faster on the phone and saves storage. Ableton can export one alongside the WAV.
- One completion can hold several files. A group of sounds appears as a single set, with each audio file playable on its own.
- When several files are uploaded together, show progress for each. If one fails, keep the others and let me retry it. The objective can be completed once at least one accepted file is stored.
- Uploaded files are stored in the app's own Dropbox folder, separate from my normal folders.
- A file picked from Dropbox is copied into the app's own folder, so moving or deleting my original doesn't break the history.
- Limit each uploaded file to 90 MB, and explain the limit before upload. Larger files, up to 150 MB, go through the Dropbox picker.
- v1 does not judge the proof. It checks that the file exists and is an accepted type.
- This app is a progress log, not a backup of my music.

## Domain model

- **Milestone**: a roadmap stage, with an order and a status
- **Objective**: title, kind (`ableton`, `release_setup`, `publish`), size (`tiny`, `normal`), accepted proof types, whether it counts toward the Ableton minimum, repeatable or one-time, optional milestone, optional prerequisites
- **Track**: title, kind (`original`, `remix`) and status (`current`, `set_aside`, `released`). Its remaining steps are one-time objectives
- **Week**: ISO week in my time zone, its menu, and a status (`open`, `won`, `missed`)
- **Completion**: objective, week, timestamp, note, one or more proofs
- **Rest**: a track, or a completion with a name of its own, the day it was set down, the day it is back, a note, and whether I was told
- **Device**: where a browser takes notifications, and the keys to write to it
- **Share**: a completion and the unguessable ID in its link
- **Proof**: type, file reference, size, original file name
- **Spinner**: type (`loop`, `sound`), my own lists if I changed them, and the latest spin

## Architecture

Ports and adapters, in TypeScript. The domain package imports no framework, database or filesystem code.

| Port | v1 adapter | Local development and tests | Possible later adapter |
| --- | --- | --- | --- |
| Repository | Cloudflare D1 | Local SQLite | PostgreSQL |
| ProofStorage | Dropbox, app folder only | Local disk | Cloudflare R2, S3 |
| ProofPicker | Dropbox Chooser | Fixture files | iCloud, Google Drive |
| Identity | Cloudflare Access, my email only | Fixed single user | Real authentication |
| Notifier | Web push | In-memory | APNs, email |
| Scheduler | Workers Cron Triggers | Called directly | Any job runner |
| Clock | System clock | Fake clock | |
| Random | System random numbers | Fixed picks in the domain tests | |

The API and the Claude connector are two entry points to the same use cases. Neither contains rules of its own.

**TypeScript:** follow [docs/typescript.md](docs/typescript.md). Model states as discriminated unions, validate outside data, and return expected failures as values. Type-check with TypeScript 7, and lint with TypeScript 6 through a package alias until typescript-eslint supports 7.

Every record carries an `ownerId` from day one, so adding users is not a rewrite. Build no other multi-user features in v1.

**Suggested stack:** React and TypeScript, Tailwind CSS, shadcn/ui, a small API on Cloudflare Workers, D1, Vitest, Playwright. Use Vite rather than Next.js, because a private app gains little from server rendering.

**Hosting:** Cloudflare's free tier runs the web app, API, login, database and scheduled reminders. Confirm current limits, and whether Access asks for a payment card, before setup.

**Files:** my existing paid Dropbox account.

- Register a Dropbox app with **App folder** access, so its stored credentials can't read the rest of my Dropbox.
- To attach an existing render, the Chooser returns a short-lived direct link, and the server saves a copy into the app folder.
- Keep the Dropbox refresh token as a server secret. It never reaches the browser.
- Play files through the API, with support for byte-range requests so seeking works on iPhone. Don't store Dropbox links, because they expire.
- Before building this adapter, prove the whole path with one real file: choose, copy, then play and seek on the iPhone. If it fails, use Cloudflare R2 instead.

**Security:** the whole app sits behind Cloudflare Access, except the links I choose to share, under `/share`. The API validates the Access token itself. A shared link opens one achievement and its sounds and pictures, through the app. No proof file gets a public Dropbox link.

**Why not iCloud:** a web app can't read or write my iCloud Drive directly. Using Apple's CloudKit instead would tie storage to a paid Apple developer account. The storage port leaves room for it if this becomes a native app.

## Claude connector

An MCP server on the same Worker lets Claude, and Claude Duet if it accepts custom connectors, read the week and make small changes. The tools, limits and first test are in [docs/claude-connector.md](docs/claude-connector.md). Completing an objective is never a tool.

## Design

Mockups, colors and type are in [docs/design.md](docs/design.md).

**Feel:** a wall of realistic audio gear, not a productivity dashboard. Each objective is a device with one drawing on its screen. Few words, one wide typeface, and orange light for whatever is won. There is a light finish and a dark one, and the app follows the setting of the Mac or iPhone.

- **This week** is the home screen. It answers one question: what is my one thing? The menu is a row of devices. Opening one fills the whole window. The current track, its next step and the Ableton count sit above the menu, and the last release and this month's SoundCloud post sit below it.
- **Winning a week** gets one satisfying moment, then gets out of the way.
- **History** is a timeline of weeks. Audio proof shows a waveform and plays in place, so it becomes a record of my sound improving. Choosing a track shows only its versions, and plays them in order.
- **Roadmap** shows the current stage in full and later stages collapsed.
- **Spin** has two large knobs that turn, slow down and land on something to make.
- On the phone, the player stays reachable with a thumb while browsing.
- Meet WCAG AA contrast, support the keyboard, and respect reduced motion.

Use shadcn/ui for dialogs, menus, forms and other standard parts, and restyle them with the app's own tokens. Hand-build the week card, timeline and player. Don't ship the default shadcn/ui look.

## Seed roadmap

**Assumed done:** a working artist name, a SoundCloud profile, and a dedicated email account. Load these as completed setup items without crediting a week. Personal details, such as the artist name, belong in the app's data, never in the code or docs.

Everything here is editable in the app, on the Mac and the phone: I can add, reword, change, remove and reorder objectives. A removed one can be put back. The stages themselves are fixed for now. Check current requirements before acting on any legal, tax or royalty item.

### 1. Publish something small on SoundCloud
This comes first, because the SoundCloud profile is assumed to exist and nothing below is needed to post there.
- Make a short original from scratch, rough edges allowed
- Publish it, with the public link as proof

### 2. Become releasable
- Open each artist with my name on Spotify, and note their genre and whether they are still releasing. Keep the name unless this turns up a close clash
- Search the name on Apple Music, SoundCloud, YouTube, Instagram and the USPTO trademark database
- Claim matching handles, including a YouTube channel
- Compare distributors, including how each keeps artists with the same name apart
- Create the distributor account

**Visual identity, no design skill needed**
- Save 15 covers, logos or posters I like, and write one line on what they share
- Pick two colors and one typeface from that board
- **Tiny:** set the name in five typefaces and choose one as a text-only logo
- **Tiny:** take 20 photos of textures, lights or gear that could become cover art
- Make a profile image, a banner and one reusable cover template
- Optional: shortlist three designers whose existing work fits the board, then ask each for a price, the number of revisions, the source files and written usage rights
- Refresh the existing SoundCloud profile with the new image and bio

### 3. Release one original on streaming services
- Start a new original using only sounds I made or whose license I have checked
- Keep a list of every sample used, its source and its license
- Complete the arrangement from start to end
- Finish a mix pass, and compare it with two reference tracks
- Export a final master
- Create cover art that meets the distributor's requirements
- Write down songwriter credits and splits
- When submitting the first release, choose the option for a new artist, not an existing profile with the same name
- Upload with a release date at least 4 weeks out
- Claim the Spotify for Artists profile, and check that the release is not on another artist's page
- Pitch the track in Spotify for Artists at least 7 days before release

### 4. Collect what it earns
- Join a performing rights organization as a songwriter
- Join The MLC
- Register with SoundExchange
- Register the released track with each one

### 5. Make it a habit
- Starting target: something on SoundCloud each month, and an original on streaming services each quarter
- After three months, compare the target with what I actually did and adjust it
- Keep one finished track in reserve
- Decide whether income or risk justifies an LLC

### Repeatable Ableton objectives
- Start a new 8-bar idea
- Turn a loop into a full arrangement sketch
- Save three original sounds from a sound design session
- Make something using only one new plugin
- Recreate a sound from a reference track
- Work one session on a remix or bootleg (uploading it without permission risks a takedown, including on SoundCloud)
- Finish a mix pass
- **Tiny:** open an old project and bounce it
- **Tiny:** make one patch and save it
- **Tiny:** open an unfinished track, fix one thing, and bounce it

## Not in v1

App Store release, accounts, social features beyond sharing a link, AI feedback on tracks, native apps, points or badges.

## Done when

- [ ] Domain tests cover: one eligible completion wins a week, the two-Ableton-weeks minimum including four-week and five-week months, Ableton-only menus and the out-of-reach case, no completion without accepted proof, a missed week does not affect the next one, week boundaries across daylight saving changes and New Year
- [ ] Domain tests cover: a track's steps in order, only the current track on the menu, which roadmap steps it finishes, and which links count as a SoundCloud post this month
- [ ] Domain tests cover: two spins a day for each spinner, a second spin that differs from the first, a new day in my time zone, and which lists are refused
- [ ] Domain tests cover: which songs can rest, that a resting track leaves the menu, picking up, resting longer and letting go, and a notification that comes once, at 6 PM in my time zone
- [ ] An automated check fails if the domain package imports an adapter or framework
- [ ] A Playwright test uploads an MP3 on a desktop viewport, completes an objective, then plays it on an iPhone-sized viewport
- [ ] A Playwright test completes an objective on an iPhone-sized viewport with several photos. It can edit the roadmap too. The phone's weekly screen offers no swap, edit or track actions, apart from those of a resting song
- [ ] A fixture ZIP lists its contents correctly, and an oversized file is refused with a clear message
- [ ] The same contract tests pass against the local and production repository and storage adapters
- [ ] A test uploads four MP3s together with one forced failure, retries it, and shows one set with four playable sounds
- [ ] Deleting the original after picking it from Dropbox leaves the proof playable
- [ ] Requests without a valid Access token are refused, including direct file URLs. Only a link I shared opens without one, and nothing opens it once it is turned off
- [ ] Reminder timing is tested with a fake clock
- [ ] Type check, lint and all tests pass in CI, using the settings in docs/typescript.md with no file-wide exceptions
- [ ] Type tests prove that a completion without proof and a won week without a winner do not compile
- [ ] Connector tests cover sign-in, invalid arguments and menu rules, and confirm there is no way to complete an objective or fetch a file
- [ ] `docs/` matches the app, with current screenshots and diagrams that render on GitHub
- [ ] The README covers local setup, Cloudflare and Dropbox setup, phone installation, and export of all data and proof

## Build order

1. CI checks, domain, local adapters, seed data, and the weekly screen
2. Proof upload, completion and history
3. Branch protection, Dropbox proof of concept, Cloudflare and Dropbox adapters, deployment, the Roadmap screen with editing, the phone view with audio playback, and the spinners
4. Claude connector, starting with its one-tool test, then reminders and export. The reminders use the same web push as resting songs, not a Claude Duet routine

After step 2, stop and let me use it locally on my Mac for real before going further.

## Kickoff prompt

> Read SPEC.md. Ask me only the questions whose answers would change the design, then build steps 1 and 2 of the build order. Use the matching "Done when" items as your finish line, and show me the test output as evidence. Open small pull requests, and review and merge them as docs/workflow.md describes. Update the docs in the same pull request, as CLAUDE.md describes. List any place you departed from the spec.
