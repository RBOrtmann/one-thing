# Decisions

Each entry records a choice, the reason for it, and what would make me revisit it. When a decision changes, add a new entry and mark the old one as replaced.

| # | Decision | Status |
| --- | --- | --- |
| 1 | [One web app for Mac and iPhone](#1-one-web-app-for-mac-and-iphone) | Accepted |
| 2 | [React and TypeScript](#2-react-and-typescript) | Accepted |
| 3 | [Ports and adapters](#3-ports-and-adapters) | Accepted |
| 4 | [Cloudflare for hosting](#4-cloudflare-for-hosting) | Accepted |
| 5 | [Dropbox for proof files](#5-dropbox-for-proof-files) | Accepted, pending a playback test |
| 6 | [Strict TypeScript, pinned to 6.0](#6-strict-typescript-pinned-to-60) | Accepted |
| 7 | [A Claude connector that can't complete objectives](#7-a-claude-connector-that-cant-complete-objectives) | Accepted, pending a Claude Duet test |

## 1. One web app for Mac and iPhone

**Why:** one codebase serves both devices, and it can be installed to the Dock and Home Screen without the App Store.

**Trade-off:** fewer system features than a native app, and no direct access to iCloud Drive.

**Revisit if:** the app is going to the App Store.

## 2. React and TypeScript

**Why:** I already know both, so I can review the code well. TypeScript interfaces also describe ports clearly.

**Trade-off:** more code and tooling than a lighter framework such as Svelte.

**Revisit if:** a native app replaces the web app.

## 3. Ports and adapters

**Why:** storage, login and hosting can change without touching the rules. The rules can also be tested without a network.

**Trade-off:** more structure than a small app strictly needs.

**Revisit if:** the interfaces cost more time than they save.

## 4. Cloudflare for hosting

**Why:** one free service covers the web app, API, database, login and scheduled reminders. Supabase's free projects pause after a week without activity, which is when reminders matter most. The Raspberry Pi stays dedicated to Pi-hole.

**Trade-off:** the Workers runtime differs from Node, and free limits can change.

**Revisit if:** the app outgrows the free limits.

## 5. Dropbox for proof files

**Why:** I already pay for it, it has plenty of space, and many renders are already there.

**Trade-off:** it adds sign-in tokens and a separate service to the playback path.

**Revisit if:** playing or seeking on the iPhone is unreliable. Cloudflare R2 would replace it.

## 6. Strict TypeScript, pinned to 6.0

**Why:** strict settings and type-aware linting catch unhandled states and unsafe data early. typescript-eslint 8.77 supports TypeScript only up to 6.0, and those lint rules matter more here than the faster TypeScript 7 compiler.

**Trade-off:** slower type checks, and more upfront care with types.

**Revisit if:** typescript-eslint supports TypeScript 7.

## 7. A Claude connector that can't complete objectives

**Why:** asking Claude about the week is easier than opening another app, and MCP works with any Claude surface that supports custom connectors. Completion stays manual because attaching proof is the habit the app exists to build.

**Trade-off:** one more entry point to secure and test.

**Revisit if:** Claude Duet can't use custom connectors, or the connector goes unused.
