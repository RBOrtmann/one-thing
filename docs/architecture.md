# Architecture

> **Status:** built and online. The weekly reminders and the notifications for resting songs haven't been tried on a real device yet. The MCP server answers Claude with three tools that read, and two that make changes are planned. The version for one computer is built too. Update this page in the same pull request as any change to the structure.

## Overview

The app uses ports and adapters. The domain holds the rules and knows nothing about React, Cloudflare or Dropbox. It describes what it needs as TypeScript interfaces, called ports. Adapters implement them.

```mermaid
flowchart LR
    UI[React app] --> API[API on Workers]
    FRIEND[A friend's browser] --> SHARE[Shared links on Workers]
    SHARE --> UC
    API --> ID([Identity]) --> ACC[Cloudflare Access]
    API --> UC[Use cases]
    CL[Claude] --> MCP[MCP server on Workers]
    MCP --> ID
    MCP --> UC
    CRON[Cron Triggers] --> UC
    subgraph Core[Domain package]
        UC --> RULES[Week, menu and proof rules]
        UC --> REPO([Repository])
        UC --> STORE([ProofStorage])
        UC --> NOTE([Notifier])
        UC --> CLOCK([Clock])
        UC --> RANDOM([Random])
    end
    REPO --> D1[(Cloudflare D1)]
    STORE --> DBX[(Dropbox app folder)]
    NOTE --> PUSH[The browser's push service]
    CLOCK --> SYS[System clock]
    RANDOM --> NUM[System random numbers]
```

Rounded shapes are ports. The API, the shared links, the MCP server and Cron Triggers are entry points, and none of them contains rules. The [Claude connector](claude-connector.md) page describes the MCP server. `ProofPicker` has two halves: Dropbox's file picker runs [in the browser](../apps/web/src/dropbox-picker.ts), and the server opens the link it gives through the `PickedFiles` port.

## Ports and adapters

| Port | Production | Local development and tests | Possible later |
| --- | --- | --- | --- |
| Repository | Cloudflare D1 | SQLite | PostgreSQL |
| ProofStorage | Dropbox app folder | Local disk | Cloudflare R2, S3 |
| ProofPicker | Dropbox Chooser | Fixture files | iCloud, Google Drive |
| Identity | Cloudflare Access | Fixed single user | Real accounts |
| Notifier | Web push | A stand-in in the tests, and none locally | APNs, email |
| Scheduler | Cron Triggers | Called directly | Any job runner |
| Clock | System clock | Fake clock | |
| Random | System random numbers | The same, and fixed picks in the domain tests | |

The same contract tests run against the local and production versions of Repository and ProofStorage. They are in [`repository-contract.ts`](../packages/adapters/test/repository-contract.ts) and [`proof-storage-contract.ts`](../packages/adapters/test/proof-storage-contract.ts). D1 runs them in Cloudflare's local runtime. Dropbox runs them against [a stand-in](../packages/adapters/test/fake-dropbox.ts), so a change to how it is used still needs a check by hand with the real service. Only the Worker uses these two.

A use case reads everything for one owner at once, together with a version number, and saves all its changes together. If anything else was saved in between, nothing is written, and the use case decides again from fresh records. This keeps two open windows from overwriting each other.

## Data model

```mermaid
erDiagram
    MILESTONE |o--o{ OBJECTIVE : groups
    TRACK |o--o{ OBJECTIVE : "is finished by"
    WEEK ||--|{ MENU_ITEM : offers
    OBJECTIVE ||--o{ MENU_ITEM : "appears as"
    WEEK ||--o{ COMPLETION : records
    OBJECTIVE ||--o{ COMPLETION : "is completed by"
    COMPLETION ||--|{ PROOF : "is backed by"
    COMPLETION ||--o| SHARE : "can be opened by"
    TRACK |o--o| REST : "can be in"
    COMPLETION |o--o| REST : "can be in"
    COMPLETION |o--o| TRACK : "can grow into"
    UPLOAD |o--o| PROOF : "can become"

    OBJECTIVE }o--o{ OBJECTIVE : "waits for"

    MILESTONE {
        string title
        string note
        int position
    }
    OBJECTIVE {
        string title
        string kind "ableton, release_setup, publish"
        string size "tiny, normal"
        bool countsAsAbleton
        string progress "repeatable, to_do, done"
        bool optional
        int position
        string acceptedProofs
        string trackStep "arrange, mix, master, publish"
        bool removed "kept, so it can be put back"
    }
    TRACK {
        string title
        string kind "original, remix"
        string status "current, set_aside, released"
    }
    WEEK {
        string isoWeek
        string status "open, won, missed"
    }
    MENU_ITEM {
        int position
    }
    COMPLETION {
        datetime completedAt
        string title "copied, so edits keep history"
        string kind "copied"
        bool countsAsAbleton "copied"
        string note
    }
    PROOF {
        string type
        string fileReference
        int size
        string originalName
        string entries "ZIP only"
        string waveform "audio only"
    }
    SHARE {
        string id "random, and the end of the link"
    }
    REST {
        string title "a sketch only"
        date setDownOn
        date backOn
        string note
        bool nudged
    }
    DEVICE {
        string address "at the browser's push service"
        string publicKey
        string secret
    }
    SPINNER {
        string type "loop, sound"
        string lists "mine, or empty for the app's own"
        string spin "the latest one"
    }
    UPLOAD {
        string file
        string proof "what the server found"
    }
```

A spinner stands on its own: nothing else refers to it. It has a record only once I spin it or edit its lists. A spin is a copy of what came up, so editing the lists doesn't change it.

A share lets whoever knows its ID see one completion. Turning a link off removes the record, so the ID leads nowhere from then on. A friend's request reads only the completion behind the link, not all the records.

A rest belongs to a track or to a completion, never both. Picking the song up or letting it go removes the record. Whether it is ready is worked out from the date. A track that grew out of a rested sketch remembers its completion, so resting that sketch again rests the track.

A device is a browser that agreed to show notifications. It stands on its own, and is removed when its push service says that it is gone.

An upload is a file that has been stored and checked, and is waiting to be used. Completing an objective with it turns it into proof. The server remembers what it found, so the browser only sends back the file's ID. Uploads that are never used stay on disk for now.

A track's remaining steps are ordinary one-time objectives, so the menu, swaps, proof and history treat them like any other. A roadmap objective has a `trackStep` but no track when a track's step can finish it. The database allows one current track for each owner. Which steps are done, the last release and this month's SoundCloud post are worked out from objectives and completions, not stored.

An objective taken off the roadmap stays in the database, marked as removed. The repository returns those in a list of their own, so no rule can use one by accident. Completions still point to it.

A milestone's status (done, current or later) is worked out from its objectives instead of being stored, so the two can't disagree. In SQLite and D1, a week's menu, everything it has offered and a completion's proofs are stored as JSON lists inside their own row, because they are always read and written together. Each row is checked with Zod before it becomes a domain object. Every record also has an `ownerId`, so support for more users would not need a redesign.

## Attaching proof from Dropbox

```mermaid
sequenceDiagram
    actor Me
    participant App as React app
    participant API
    participant DBX as Dropbox
    participant DB as D1
    Me->>App: Pick from Dropbox
    App->>DBX: Open Chooser
    DBX-->>App: Short-lived direct link
    App->>API: Name and link
    API->>API: Check that the link is Dropbox's
    API->>DBX: Download from the link
    DBX-->>API: File content
    API->>DBX: Upload a copy to the app folder as it arrives
    API->>DBX: Read the first bytes, to check the type
    API->>DB: Remember the upload
    API-->>App: File ID, type and ZIP contents
```

From here on it is an upload like any other. The app keeps its own copy, so moving or deleting the original does not break the history.

Dropbox's own script has to run in the page for this, so it could do whatever the page can. It loads only online, once an objective that accepts files is opened. The link comes from the browser, so the server follows it only if it is one of Dropbox's.

## Uploading proof

```mermaid
sequenceDiagram
    actor Me
    participant App as React app
    participant API
    participant Files as ProofStorage
    participant DB as Repository
    Me->>App: Choose files
    loop Each file, on its own
        App->>API: Send the file
        API->>Files: Save it, then check its first bytes
        API->>DB: Remember the upload
        API-->>App: File ID, type and ZIP contents
    end
    Me->>App: Complete
    App->>API: Objective, file IDs and note
    API->>DB: Save the completion and the week together
    API-->>App: Whether it won the week
```

A file that is cut off is never stored, and one that is refused is removed again. One that fails can be sent again without sending the others.

A file is accepted if its name ends in a known type and its first bytes match. The type sent to the browser later comes from this check, never from the upload request.

## Playing audio on the iPhone

```mermaid
sequenceDiagram
    participant Phone as iPhone
    participant API
    participant DBX as Dropbox
    Phone->>API: Request part of a file
    API->>API: Check the Access token
    API->>DBX: Fetch that part
    DBX-->>API: Audio bytes
    API-->>Phone: Partial content
```

Partial requests make seeking work. This path was the riskiest part of the design, so it was [tested with a real file](decisions/README.md#5-dropbox-for-proof-files) before the adapter was built. Cloudflare R2 remains the fallback.

A file is passed on to Dropbox as it arrives, without the app looking at it on the way. A large one never has to fit in memory, and its size adds little processor time. The first real copy, of 17 MB, used 11 milliseconds for the whole request. The free plan allows [10 milliseconds, with some room for going over now and then](https://developers.cloudflare.com/workers/platform/limits/#cpu-time). Dropbox shows the file only after a last request that gives its size, so an upload that breaks off leaves nothing behind.

## Opening a shared link

```mermaid
sequenceDiagram
    actor Friend
    participant Messages
    participant Share as /share on Workers
    participant DB as D1
    participant DBX as Dropbox
    Messages->>Share: Get the page
    Share->>DB: Find the completion behind this ID
    Share-->>Messages: Title and picture for the preview
    Friend->>Share: Open the page, then its content
    Share-->>Friend: Objective, week, and a list of sounds, pictures and links
    Friend->>Share: File 0 of this link
    Share->>DB: Find it again, so a link that was turned off stops at once
    Share->>DBX: Fetch it
    Share-->>Friend: The sound, or the photo without its details
```

- Messages doesn't run scripts, so the server writes the title and picture into the page. [Apple's guide](https://developer.apple.com/documentation/technotes/tn3156-create-rich-previews-for-messages) says what it looks for.
- [`share.ts`](../apps/api/src/share.ts) answers these requests. It is never told who the owner is, so it can reach only what a link leads to. A file goes by its place in the list, not by its real ID.
- The page is a second, small build of the web app, with its own [Vite settings](../apps/web/vite.share.config.ts). Everything it loads is under `/share`.

## Sending a nudge

```mermaid
sequenceDiagram
    actor Me
    participant App as React app
    participant API
    participant DB as D1
    participant Push as Browser's push service
    participant SW as Service worker
    Me->>App: Let a song rest or turn on reminders, and allow notifications
    App->>Push: Sign this device up, with the app's public key
    App->>API: The device's address and keys
    API->>DB: Remember the device
    loop Every hour, by Cron Trigger
        API->>DB: Between 6 and 9 PM, is there a song or a weekly reminder to announce?
        API->>Push: Message only the device can read, signed
        Push-->>SW: Message, also while the app is closed
        SW-->>Me: Notification
        API->>DB: Remember that it was announced
    end
    Me->>SW: Press it
    SW->>App: Open the song, or this week
```

- [`web-push.ts`](../packages/adapters/src/web-push.ts) encrypts and signs the messages [without a library](decisions/README.md#25-web-push-for-resting-songs-without-a-library). Apple, Google, Mozilla or Microsoft carries them and can't read them.
- The app sends only to those four companies' push services. An address comes from a browser, so anything else is refused.
- [`nudges.ts`](../packages/domain/src/nudges.ts) decides about songs, and [`reminders.ts`](../packages/domain/src/reminders.ts) about the [weekly reminders](features.md#weekly-reminders). The day of the last reminder is stored with the owner.
- Cloudflare starts the check every hour in UTC, and the domain decides whether it is evening in my time zone. Clock changes need no care that way.
- [The service worker](../apps/web/service-worker/sw.ts) only shows notifications and opens what they are about. It never touches what the app loads, so it can't keep an old version around. It is [a build of its own](../apps/web/vite.sw.config.ts), because it has to be one file at the top of the site.

## Downloading everything

The API packs [the export](features.md#keeping-a-copy) while it is being downloaded: first the records as JSON, then one proof file after another, straight from Dropbox. Nothing is stored on the way, and no file has to fit in memory. It is a TAR instead of a ZIP, [to save processor time](decisions/README.md#21-export-as-a-tar-made-while-it-downloads). Cloudflare's free plan allows 50 requests to other services for each download, so one holds at most 40 files. The browser isn't told the size ahead of time. If Dropbox fails partway, the download fails too, instead of ending early as if it were complete.

## Running online

[`worker.ts`](../apps/api/src/worker.ts) is the entry point, [`wrangler.jsonc`](../wrangler.jsonc) says how Cloudflare runs it, and [Going online](going-online.md) lists the steps.

- Cloudflare serves the web app's files itself, and sends only `/api`, `/mcp` and `/share` to the Worker, apart from the shared page's own files in `/share/app` and `/share/art`. The files are the same for everyone and hold no personal data.
- Outside `/share`, the Worker refuses everyone but me. It brings the D1 database up to date, loads the starter roadmap into an empty one, then answers with the same API as on one computer.
- Wrangler bundles it into one file. Code that needs Node, for SQLite and local files, has its own entry, `@one-thing/adapters/local`, so it can't end up in the bundle.
- A Worker has 128 MB of memory. A ZIP can be 150 MB, so the app reads only the list of files at its end.
- Once a sign-in expires, Cloudflare answers the web app's requests itself. The web app marks them with `X-Requested-With`, so the answer is a plain refusal instead of a redirect it can't follow, and then it offers to sign in again.
- Dropbox may ask the app to slow down. The app waits up to 30 seconds and tries again, at most three times. Sending a file can't be repeated that way, so it fails and offers Retry.

## Running on one computer

`npm start` builds the web app, then runs one Node process that serves it together with the API. It uses the system clock, SQLite and a fixed user.

- Proof files are in the `proof` folder inside the data folder, named by random ID. A file appears there only once all of it has arrived.
- Audio is sent in the parts the browser asks for, so seeking works. One audio element plays everything on the history page.
- It listens only on this computer, and refuses requests that use any other host name. There is no sign-in, so this version must not be put online.
- The API accepts changes only as JSON, and files only as `application/octet-stream`. A page on another website can't send either.
- The web app checks every answer from the API with the same Zod schemas the API is written against, in [`contract.ts`](../apps/api/src/contract.ts).

## Security

This describes the online version.

- Cloudflare Access allows only my email address. The Worker checks the Access token itself on every request, before it touches any data: [Cloudflare must have signed it](decisions/README.md#15-check-cloudflares-signature-in-the-app), for this app and for my address. My address is a setting, not part of the code.
- The Claude connector at `/mcp` has [a sign-in of its own](decisions/README.md#22-a-sign-in-of-its-own-for-the-connector), checked the same way. Neither sign-in opens the other's part.
- The Dropbox app has access to its own folder only. Its refresh token is a server secret.
- Links I share are [the one part that works without a sign-in](decisions/README.md#24-shared-links-under-one-public-path). They open only what I shared, and proof files have no public Dropbox links. The page allows scripts only from the app itself, sends no address to the websites it links to, and asks search engines to stay away.
- The private key that signs notifications is a server secret too. The browser gets only its public half.
- The hourly check has no address, so nobody can start it from outside.
- Secrets never enter the repository.

## Layout

```text
apps/web/          React app
apps/api/          Worker: API routes, the MCP server, shared links and the hourly check
packages/domain/   Rules, use cases and ports
packages/adapters/ Implementations of the ports
docs/              Documentation
```

`npm run lint` fails if `packages/domain` imports anything from outside its own folder, which is kept flat, and [`tests/boundary.test.ts`](../tests/boundary.test.ts) proves that it does.
