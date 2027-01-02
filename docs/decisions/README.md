# Decisions

Each entry records a choice, the reason for it, and what would make me revisit it. When a decision changes, add a new entry and mark the old one as replaced.

| # | Decision | Status |
| --- | --- | --- |
| 1 | [One web app for Mac and iPhone](#1-one-web-app-for-mac-and-iphone) | Accepted |
| 2 | [React and TypeScript](#2-react-and-typescript) | Accepted |
| 3 | [Ports and adapters](#3-ports-and-adapters) | Accepted |
| 4 | [Cloudflare for hosting](#4-cloudflare-for-hosting) | Accepted |
| 5 | [Dropbox for proof files](#5-dropbox-for-proof-files) | Accepted |
| 6 | [Strict TypeScript, with 7 and 6 side by side](#6-strict-typescript-with-7-and-6-side-by-side) | Accepted |
| 7 | [A Claude connector that can't complete objectives](#7-a-claude-connector-that-cant-complete-objectives) | Accepted, pending a Claude Duet test |
| 8 | [Agents review and merge routine changes](#8-agents-review-and-merge-routine-changes) | Accepted |
| 9 | [npm workspaces, with TypeScript run directly by Node](#9-npm-workspaces-with-typescript-run-directly-by-node) | Accepted |
| 10 | [Node's built-in SQLite for local data](#10-nodes-built-in-sqlite-for-local-data) | Accepted |
| 11 | [Hono for the API](#11-hono-for-the-api) | Accepted |
| 12 | [Cut-paper prints instead of dark studio hardware](#12-cut-paper-prints-instead-of-dark-studio-hardware) | Replaced by 27 |
| 13 | [A track's steps are ordinary objectives](#13-a-tracks-steps-are-ordinary-objectives) | Accepted |
| 14 | [The same SQL for SQLite and D1](#14-the-same-sql-for-sqlite-and-d1) | Accepted |
| 15 | [Check Cloudflare's signature in the app](#15-check-cloudflares-signature-in-the-app) | Accepted |
| 16 | [Wrangler for deploying](#16-wrangler-for-deploying) | Accepted |
| 17 | [A public repository](#17-a-public-repository) | Accepted |
| 18 | [Files are passed on first and checked after](#18-files-are-passed-on-first-and-checked-after) | Accepted |
| 19 | [Edit the roadmap in the app, and keep what is removed](#19-edit-the-roadmap-in-the-app-and-keep-what-is-removed) | Accepted |
| 20 | [Spinners that are limited and saved](#20-spinners-that-are-limited-and-saved) | Accepted |
| 21 | [Export as a TAR, made while it downloads](#21-export-as-a-tar-made-while-it-downloads) | Accepted |
| 22 | [A sign-in of its own for the connector](#22-a-sign-in-of-its-own-for-the-connector) | Accepted, pending the first connection |
| 23 | [The connector's protocol without a library](#23-the-connectors-protocol-without-a-library) | Accepted |
| 24 | [Shared links under one public path](#24-shared-links-under-one-public-path) | Accepted |
| 25 | [Web push for resting songs, without a library](#25-web-push-for-resting-songs-without-a-library) | Accepted |
| 26 | [Weekly reminders from the app, not from a routine](#26-weekly-reminders-from-the-app-not-from-a-routine) | Accepted |
| 27 | [Audio hardware instead of cut-paper prints](#27-audio-hardware-instead-of-cut-paper-prints) | Accepted |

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

**Tested on December 24, 2026,** with a throwaway page on Cloudflare and one of my own tracks. A 39 MB WAV played in Safari on my iPhone, and three skips each landed within about a tenth of a second. The first part of the file arrived in about half a second. The app itself then played a sound from the Home Screen too, and the test page was deleted.

The Dropbox file picker worked on the iPhone too, but asking Dropbox to save from the picker's link (`save_url`) failed with `not_found` the one time it was tried, for a reason I don't know. Downloading the link and uploading the copy worked, so the app will do that.

**Revisit if:** playing or seeking on the iPhone is unreliable. Cloudflare R2 would replace it.

## 6. Strict TypeScript, with 7 and 6 side by side

**Why:** strict settings and type-aware linting catch unhandled states and unsafe data early. TypeScript 7 is the current, faster compiler, but typescript-eslint 8.77 supports only up to 6.0. Aliases let each tool use the version it needs.

**Trade-off:** two compilers to keep updated, and an editor may use a different one from CI.

**Revisit if:** typescript-eslint supports TypeScript 7. Then remove the aliases.

## 7. A Claude connector that can't complete objectives

**Why:** asking Claude about the week is easier than opening another app, and MCP works with any Claude surface that supports custom connectors. Completion stays manual because attaching proof is the habit the app exists to build.

**Trade-off:** one more entry point to secure and test.

**Revisit if:** Claude Duet can't use custom connectors, or the connector goes unused.

## 8. Agents review and merge routine changes

**Why:** reviewing every change would slow the project and take time from making music. Automated checks and a reviewer that didn't write the code catch most mistakes, and pull requests keep each change easy to undo.

**Trade-off:** a reviewer built on the same model can miss the same things as the builder. That is why risky changes still come to me.

**Revisit if:** bugs reach `main` that a person would have caught, or too many routine changes wait for me.

## 9. npm workspaces, with TypeScript run directly by Node

**Why:** npm comes with Node, and Node 22 can run TypeScript files by removing the types. The packages need no build step of their own, so there is less to configure and nothing to keep in sync.

**Trade-off:** imports must include the `.ts` ending, and Node 22.19 or later is required.

**Revisit if:** a package is published, or the workspace grows enough to need cached builds.

## 10. Node's built-in SQLite for local data

**Why:** it is part of Node, so there is nothing to install or compile. It uses the same SQL as Cloudflare D1.

**Trade-off:** Node 22 still marks it as experimental and prints a warning.

**Revisit if:** a Node update breaks it. The Repository port keeps a replacement small.

## 11. Hono for the API

**Why:** it is small and runs on both Node and Cloudflare Workers, so the same routes serve my Mac now and the hosted app later.

**Trade-off:** one more dependency than writing the routes by hand.

**Revisit if:** it stops supporting either one.

## 12. Cut-paper prints instead of dark studio hardware

**Why:** the first design read as text on a background. A drawing and a color for each objective make the week something to look at, and make an objective recognizable in the history. The drawings are made by a script, so they share one style, need no image files from elsewhere, and a new one is a few lines.

**Trade-off:** more color and motion than before, and an objective added later shares a drawing until one is made for it. The drawings add about 45 KB to the first visit.

**Revisit if:** the motion gets tiring in weekly use, or the roadmap grows past what 14 drawings can cover.

## 13. A track's steps are ordinary objectives

**Why:** every rule for menus, swaps, proof and history already works on objectives, so a track adds only its own title, kind and status. A step also finishes the matching roadmap step, because asking for the same work twice would make the roadmap feel like paperwork.

**Trade-off:** the four steps are the same for every track. A roadmap step finished this way has no completion of its own, so the history shows the track's step instead.

**Revisit if:** tracks need steps of their own, or a roadmap step gets finished by a track I didn't mean to count.

## 14. The same SQL for SQLite and D1

**Why:** D1 is SQLite, so both adapters share their tables, commands and row checks. A fix or a new column reaches both, and moving data from the Mac to Cloudflare needs no conversion.

- **Saving:** D1 can't pause between reading the version and writing. Each save is one all-or-nothing batch that starts with a command that fails if the version changed. The batch also signs its save in a small table named `last_saves`, so a save whose answer got lost on the way back still counts as saved. If another save arrives in that same moment, the app can't tell, and reports the first one as failed or changed elsewhere.
- **Upgrading:** D1 can't store SQLite's `user_version`, so a table named `upgrades` records which upgrades have run. The app applies missing ones when it starts.
- **Testing:** the shared contract tests run against D1 in Miniflare, Cloudflare's local runtime. It is used only by the tests.

**Trade-off:** the SQL must stay within what both support.

**Revisit if:** the app moves to PostgreSQL.

## 15. Check Cloudflare's signature in the app

**Why:** Cloudflare Access adds a signed token to every request. The Worker checks the signature with Cloudflare's public keys, then the team, the app, the dates and my email address. A mistake in the Access rules, or a way around them, still doesn't let anyone else in.

- **Not `ctx.access`:** Cloudflare can also tell the Worker who signed in, without a token. It [doesn't do that](https://developers.cloudflare.com/workers/configuration/cloudflare-access/#ctxaccess-limitations) for a Worker that also serves a website's files, as this one will.
- **No library:** the browser-standard Web Crypto does the cryptography. The code around it is about 60 lines, and accepts only the one signing method that Cloudflare uses.

**Trade-off:** that code guards everything, so any change to it needs careful review.

**Revisit if:** the app gets real accounts, or needs another kind of token. Then use a library such as `jose`.

## 16. Wrangler for deploying

**Why:** Cloudflare's own command line tool reads one file, [`wrangler.jsonc`](../../wrangler.jsonc), bundles the code and sends it together with the web app. The tests run the bundle it makes, so what is tested is what goes online. It is a development tool and never part of the app.

- **Nothing personal in the file:** the email address, keys and time zone are secrets in Cloudflare. Cloudflare creates the database on the first deployment, so its ID isn't in the file either. Someone else could deploy their own copy without changing anything.
- **Not `cf`:** Cloudflare now recommends its newer tool for new projects. Wrangler is still supported, and it is what Cloudflare runs when it deploys from GitHub.

**Trade-off:** one more development tool to keep updated, at the same version as Miniflare.

**Revisit if:** Cloudflare stops supporting Wrangler.

## 17. A public repository

**Why:** every change to `main` goes online by itself, so `main` needs a lock. GitHub's free plan protects branches only in public repositories. Nothing in the code opens the app: the keys and my address are secrets in Cloudflare, and only my address can sign in.

**Trade-off:** anyone can read the code and look for flaws in it. Older history still holds a few personal details that the current files don't. That can't be undone, because copies may exist.

**Revisit if:** something here needs to stay private. GitHub Pro protects branches in a private repository for a few dollars a month.

## 18. Files are passed on first and checked after

**Why:** the app used to check a file while it arrived and send it on in parts of 8 MB. For 90 MB, that took 19 to 98 milliseconds of processor time on my development machine, before counting anything Cloudflare adds, and the free plan allows 10 for a request. Letting Cloudflare pass the stream on by itself avoids that work. The first bytes are read back afterward, and a file that isn't what its name says is removed.

**Trade-off:** a refused file is in the app's Dropbox folder for a moment. A file can't be sent again by itself if Dropbox is busy at the start, so I press Retry. A picked file can be 150 MB at most, because Dropbox takes no more in one request.

**Revisit if:** I need to pick larger files, or the app moves to a paid plan.

## 19. Edit the roadmap in the app, and keep what is removed

**Why:** a roadmap only fits one person if they can change it. A form in the app shows what each choice means and checks it at once. Importing a file would need a format to learn, and its own error messages.

- **Removing hides:** completions point to their objective, so deleting one would break history. A column marks it as removed instead, which also makes a wrong tap harmless.
- **A floor for the menu:** three Ableton objectives for any week, one of them tiny, are enough for a valid menu in every kind of week. Without them, a Monday could come with nothing to offer.
- **Order within a stage:** a position only has to be right within its own stage, so adding or moving one objective doesn't renumber the rest.

**Trade-off:** an older version of the app can't open the database after this upgrade, so going back means restoring a backup.

**Revisit if:** other people use the app. They could start from a template, tick what they have already done, and edit it from there with the same form. Stages would then need editing too.

## 20. Spinners that are limited and saved

**Why:** a spinner helps only if its answer sticks. With endless spins, picking an idea replaces making something.

- **On the server:** the app saves each spin and counts it, so reloading or switching to the phone doesn't bring more.
- **Not an objective:** a spin suggests what to make, and the weekly rules stay as they are.
- **Lists as text:** one line per entry is quick to change on a phone, and a whole list can be pasted. A form with a row and a tempo field for each genre would be much slower to use.
- **The app's lists stay in the code until I change mine**, so improvements to them reach a spinner I haven't edited.

**Trade-off:** past spins aren't kept, so I can't look up an idea from last week. An older version of the app can't open the database after this upgrade.

**Revisit if:** I want to see which spins became tracks, or two a day turns out to be the wrong number.

## 21. Export as a TAR, made while it downloads

**Why:** the export has to hold every proof file under a name I recognize, and the free plan gives a request about 10 milliseconds of processor time. A ZIP needs a checksum of every byte, so the app would have to read it all. A TAR needs only the name and size in front of each file, so Cloudflare can pass the files on by itself. macOS opens both.

- **Not Dropbox's own folder download:** it is one request, but the files there are named by random ID.
- **No library:** writing the format takes about 60 lines, and the tests unpack the result with the system's own `tar`.

**Trade-off:** many files take several downloads, and Windows needs a recent version to open a TAR. The processor time online hasn't been measured yet.

**Revisit if:** the download is stopped for using too much processor time, or I want the app to read a copy back in.

## 22. A sign-in of its own for the connector

**Why:** Claude signs in through Cloudflare's [Managed OAuth](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/managed-oauth/), and keeps a token for the whole Access application it signed in to. With the app's own application, that token would also open the API, where objectives are completed and files are read. A second application for `/mcp` alone has its own Audience tag, and the Worker checks which one a request came through. "Claude can't complete an objective" is then enforced by the sign-in too, not only by leaving the tool out.

**Trade-off:** one more application and one more secret to set up.

**Revisit if:** Cloudflare can't guard one path of a Worker that is protected as a whole. The connector could then be a Worker of its own.

## 23. The connector's protocol without a library

**Why:** the connector answers a handful of small JSON messages, never streams, and keeps no sessions. That is about 60 lines. The official MCP library would add several packages to the part of the app that faces the internet.

- **The version with a handshake:** Claude's connectors use it today. The [2026-07-28 version](https://modelcontextprotocol.io/specification/2026-07-28/changelog) drops the handshake, and Claude is only starting to support it. The app turns that one down in the way that tells a client to fall back.

**Trade-off:** changes to the protocol have to be followed by hand.

**Revisit if:** Claude stops supporting the handshake, or a tool needs more than one answer to one question.

## 24. Shared links under one public path

**Why:** a friend has no sign-in, and neither does Messages when it fetches a preview. Cloudflare can [make one path of a protected app public](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/#make-specific-paths-public), so everything a friend needs is under `/share` and the rest keeps its sign-in.

- **Two locks for the rest:** Cloudflare asks for the sign-in, and the Worker still checks it on every address outside `/share`. A mistake in Cloudflare's setting alone opens nothing.
- **Not Dropbox's own links:** they would show the file's name in my Dropbox, have no preview of the achievement, and be hard to keep track of.
- **A random ID instead of a password:** it has 122 random bits, and a friend only has to tap.
- **Files through the app:** each request looks the link up again, so turning it off works at once.
- **Notes, PDFs and ZIPs left out:** I wrote notes for myself, and a PDF can be a contract.

**Trade-off:** anyone can now make the Worker do a little work, which counts toward the free plan's daily limits. A photo's details are removed as it is sent, which takes some processor time. An older version of the app can't open the database after this upgrade.

**Revisit if:** someone misuses the links, or friends get accounts of their own.

## 25. Web push for resting songs, without a library

**Why:** a nudge has to reach me while the app is closed. Web push does that on the iPhone's Home Screen app and on the Mac, [without an Apple developer account](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers). It costs nothing, and needs no new service. The message has to be encrypted and signed, which the cryptography built into Workers can do in about 100 lines.

- **No library:** the common one is written for Node and would add several packages next to a private key. The format is [a fixed standard](https://www.rfc-editor.org/rfc/rfc8291), and the tests read the messages back with separate code that also reads the standard's own example.
- **Not email or a calendar event:** both need another service or more access, and neither opens the song.
- **An hourly check instead of a timer for each song:** there is one thing to run, and a missed hour fixes itself.
- **A button instead of an automatic timer:** only I know which songs need time.

**Trade-off:** one more secret, and a service worker. The browser companies can see when a message is sent, but not what it says.

**Revisit if:** notifications turn out to be unreliable on the iPhone. A calendar event or an email could take over behind the same port.

## 26. Weekly reminders from the app, not from a routine

**Why:** the spec asked whether a Claude Duet routine could remind me on Thursday and Sunday instead. The app already has everything it takes since [resting songs](#25-web-push-for-resting-songs-without-a-library): the hourly check, the signed-up devices and the messages. A routine would add parts that can stop without a word. Claude's sign-in to the connector [lasts two weeks](../claude-connector.md#security), and a missed renewal would mean no reminder.

- **At 6 PM:** the same hour as a resting song's nudge, so there is one time to expect something from the app.
- **One stored date:** the day of the last reminder is kept with the owner, so each one comes once.

**Trade-off:** the message is fixed. A routine could talk about the week and suggest something for the time I have.

**Revisit if:** notifications turn out to be unreliable on the iPhone, or a routine proves to run unattended for months.

## 27. Audio hardware instead of cut-paper prints

**Why:** after using it, cut paper felt too cartoony for an app about making music. Four rounds of mockups settled the new look: realistic devices with few words on them, soft shadows and lit edges, four matching materials, and orange and lime as the only lights. This replaces [decision 12](#12-cut-paper-prints-instead-of-dark-studio-hardware).

- **Light and dark:** both finishes from the mockups were liked, so the app follows the setting of the Mac or iPhone.
- **Made in CSS:** gradients, borders and shadows, with four small textures. There is no 3D library and there are no pictures of devices, so words stay words and every part fits any width.
- **Archivo instead of Schibsted Grotesk:** it has a very wide version, which the whole app uses. It comes from the same family of font packages as before.

**Trade-off:** more CSS than flat color needs, and two finishes to check whenever a screen changes. The tilting prints and the curved list on phones are gone with the paper.

**Revisit if:** the shadows make scrolling slow on the iPhone, or the devices take up too much room once there is more to show.
