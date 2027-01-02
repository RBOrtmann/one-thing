# One Thing

A personal app for making steady progress toward releasing music. Each week offers a short menu of objectives. Finish one, attach proof, and the week is won.

> **Status:** build steps 1 and 2 are done. So is step 3: the app is online, plays sounds from my iPhone's Home Screen, takes proof from either device, lets me edit the roadmap on both, and has two spinners for days without an idea. Picking a file from Dropbox has been tried on the iPhone, not yet on the Mac.

![The This week screen on a Mac, as a wall of audio devices: the number of the week, a knob for the track being finished, and four objectives](docs/images/this-week-mac.png)

## How it works

1. On Monday, the app proposes 3 to 5 objectives: time in Ableton, release setup, or something that takes 20 minutes.
2. I attach proof by picking a render from Dropbox, uploading files or photos, or adding a link or note.
3. One completed objective wins the week. At least two weeks a month must be won in Ableton.
4. I name one track to finish, and its next step stays on the menu until it is released.
5. On the iPhone, I can complete objectives and play back what I made.
6. I can send a friend a link to something I finished, and they can play it without signing in.
7. When a song needs time, I let it rest for a week or two, and the app tells me when to listen again.
8. When I have no idea what to make, a spinner picks a genre for a loop, or a sound to design.

## Documentation

| Read this | To learn |
| --- | --- |
| [Features](docs/features.md) | What the app does, and the rules behind it |
| [Design](docs/design.md) | Screens, visual language and accessibility |
| [Architecture](docs/architecture.md) | Structure, data model, hosting and security |
| [Going online](docs/going-online.md) | How to put it on Cloudflare and install it on an iPhone |
| [Claude connector](docs/claude-connector.md) | How Claude and Claude Duet could work with the app |
| [TypeScript guide](docs/typescript.md) | Coding rules, and what enforces them |
| [Workflow](docs/workflow.md) | How changes are checked, reviewed and merged |
| [Decisions](docs/decisions/README.md) | Why the main choices were made |
| [Specification](SPEC.md) | Full v1 scope, build order and definition of done |

## Stack

React, TypeScript, Vite, Tailwind CSS and shadcn/ui, with a small API on Cloudflare Workers. Data lives in Cloudflare D1, and proof files live in Dropbox. Tests use Vitest and Playwright.

## Progress

- [x] **1.** Domain rules, local storage, starter roadmap and the weekly screen
- [x] **2.** Proof upload, completion and history
- [x] **3.** Dropbox, deployment, the Roadmap screen with editing, and the phone view
- [ ] **4.** Claude connector, reminders and export. The export, the weekly reminders and resting songs are built, but no notification has been tried on a real device yet. Claude can read the week, history and roadmap through the connector, and its two tools that make changes are planned

## Running it

The app also works on one computer, without Cloudflare or Dropbox. Install Node 22.19 or later, then:

```sh
npm install
npm start
```

Open <http://localhost:8787>. To change a setting, put it in front of the command, such as `ONE_THING_PORT=9000 npm start`.

| Setting | Default |
| --- | --- |
| `ONE_THING_DATA` | The `data` folder here, which Git ignores |
| `ONE_THING_PORT` | `8787` |
| `ONE_THING_TIME_ZONE` | The computer's time zone, such as `America/New_York` |

To keep a copy of everything, online or on one computer, open History on the Mac and choose **Download everything**. [Features](docs/features.md#keeping-a-copy) says what is in it. The app can't read a copy back in yet.

To back up the version on one computer so it can be put back, stop the app and copy the data folder. To start over, stop the app and move that folder away.

To run the checks:

```sh
npx playwright install chromium
npm run check
```

| Command | Does |
| --- | --- |
| `npm run check` | The five checks below |
| `npm run typecheck` | Checks types with TypeScript 7 |
| `npm run lint` | Checks the coding rules and the domain package boundary |
| `npm test` | Runs the tests |
| `npm run e2e` | Builds the app and tests it in a browser |
| `npm run docs:check` | Checks documentation links and draws every diagram |
| `npm run readouts` | Draws the pictures on the screens and the app's icon again |
| `npm run screenshots` | Takes the pictures of built screens used in the documentation |
