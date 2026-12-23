# One Thing

A personal app for making steady progress toward releasing music. Each week offers a short menu of objectives. Finish one, attach proof, and the week is won.

> **Status:** build step 1 is under way. The rules, local storage and starter roadmap are in place, but there is no app to open yet. The images below are mockups.

![Mockup of the This week screen on a Mac, with four objectives and a row of pads for each week of the year](docs/images/this-week-mac.png)

## How it works

1. On Monday, the app proposes 3 to 5 objectives: time in Ableton, release setup, or something that takes 20 minutes.
2. On the Mac, I attach proof by picking a render from Dropbox or uploading files.
3. One completed objective wins the week. At least two weeks a month must be won in Ableton.
4. On the iPhone, I can review objectives and play back what I made.

## Documentation

| Read this | To learn |
| --- | --- |
| [Features](docs/features.md) | What the app does, and the rules behind it |
| [Design](docs/design.md) | Screens, visual language and accessibility |
| [Architecture](docs/architecture.md) | Structure, data model, hosting and security |
| [Claude connector](docs/claude-connector.md) | How Claude and Claude Duet could work with the app |
| [TypeScript guide](docs/typescript.md) | Coding rules, and what enforces them |
| [Workflow](docs/workflow.md) | How changes are checked, reviewed and merged |
| [Decisions](docs/decisions/README.md) | Why the main choices were made |
| [Specification](SPEC.md) | Full v1 scope, build order and definition of done |

## Planned stack

React, TypeScript, Vite, Tailwind CSS and shadcn/ui, with a small API on Cloudflare Workers. Data lives in Cloudflare D1, and proof files live in Dropbox. Tests use Vitest and Playwright.

## Progress

- [ ] **1.** Domain rules, local storage, starter roadmap and the weekly screen
- [ ] **2.** Proof upload, completion and history
- [ ] **3.** Dropbox, deployment and the phone view
- [ ] **4.** Claude connector, reminders and export

## Running it

There is no app to open yet. To run the checks, install Node 22.18 or later, then:

```sh
npm install
npx playwright install chromium
npm run check
```

| Command | Does |
| --- | --- |
| `npm run check` | Everything below |
| `npm run typecheck` | Checks types with TypeScript 7 |
| `npm run lint` | Checks the coding rules and the domain package boundary |
| `npm test` | Runs the tests |
| `npm run docs:check` | Checks documentation links and draws every diagram |
