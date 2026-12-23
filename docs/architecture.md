# Architecture

> **Status:** planned, except the checks, the domain rules, the use cases for the current week, the local SQLite repository, and the API and web app that run on one computer. Update this page in the same pull request as any change to the structure.

## Overview

The app uses ports and adapters. The domain holds the rules and knows nothing about React, Cloudflare or Dropbox. It describes what it needs as TypeScript interfaces, called ports. Adapters implement them.

```mermaid
flowchart LR
    UI[React app] --> API[API on Workers]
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
    end
    REPO --> D1[(Cloudflare D1)]
    STORE --> DBX[(Dropbox app folder)]
    NOTE --> PUSH[Web push]
    CLOCK --> SYS[System clock]
```

Rounded shapes are ports. The API, the MCP server and Cron Triggers are entry points, and none of them contains rules. The [Claude connector](claude-connector.md) page describes the MCP server. `ProofPicker` is a port used by the React app, because Dropbox's file picker runs in the browser.

## Ports and adapters

| Port | Production | Local development and tests | Possible later |
| --- | --- | --- | --- |
| Repository | Cloudflare D1 | SQLite | PostgreSQL |
| ProofStorage | Dropbox app folder | Local disk | Cloudflare R2, S3 |
| ProofPicker | Dropbox Chooser | Fixture files | iCloud, Google Drive |
| Identity | Cloudflare Access | Fixed single user | Real accounts |
| Notifier | Web push | In-memory | APNs, email |
| Scheduler | Cron Triggers | Called directly | Any job runner |
| Clock | System clock | Fake clock | |

The same contract tests run against the local and production versions of Repository and ProofStorage. The ones for Repository are in [`repository-contract.ts`](../packages/adapters/test/repository-contract.ts). For now, only the SQLite version runs them.

A use case reads everything for one owner at once, together with a version number, and saves all its changes together. If anything else was saved in between, nothing is written, and the use case decides again from fresh records. This keeps two open windows from overwriting each other.

## Data model

```mermaid
erDiagram
    MILESTONE |o--o{ OBJECTIVE : groups
    WEEK ||--|{ MENU_ITEM : offers
    OBJECTIVE ||--o{ MENU_ITEM : "appears as"
    WEEK ||--o{ COMPLETION : records
    OBJECTIVE ||--o{ COMPLETION : "is completed by"
    COMPLETION ||--|{ PROOF : "is backed by"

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
    }
```

A milestone's status (done, current or later) is worked out from its objectives instead of being stored, so the two can't disagree. In SQLite, a week's menu, everything it has offered and a completion's proofs are stored as JSON lists inside their own row, because they are always read and written together. Each row is checked with Zod before it becomes a domain object. Every record also has an `ownerId`, so support for more users would not need a redesign.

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
    App->>API: Attach link to objective
    API->>DBX: Save a copy in the app folder
    DBX-->>API: Copy finished
    API->>DB: Save proof and completion
    API-->>App: Week status
```

The app keeps its own copy, so moving or deleting the original does not break the history. Uploaded files go to the same app folder through the API.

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

Partial requests make seeking work. This path is the riskiest part of the design, so it is tested with a real file before the adapter is built. Cloudflare R2 is the fallback.

## Running on one computer

`npm start` builds the web app, then runs one Node process that serves it together with the API. It uses the system clock, SQLite and a fixed user.

- It listens only on this computer, and refuses requests that use any other host name. There is no sign-in, so this version must not be put online.
- The API accepts changes only as JSON, so a page on another website can't make them.
- The web app checks every answer from the API with the same Zod schemas the API is written against, in [`contract.ts`](../apps/api/src/contract.ts).

## Security

This describes the hosted version, planned for step 3.

- Cloudflare Access allows only my email address, and the API checks the Access token itself.
- The Dropbox app has access to its own folder only. Its refresh token is a server secret.
- Proof files have no public links.
- Secrets never enter the repository.

## Planned layout

```text
apps/web/          React app
apps/api/          Worker: API routes, MCP server and scheduled jobs
packages/domain/   Rules, use cases and ports
packages/adapters/ Implementations of the ports
docs/              Documentation
```

`npm run lint` fails if `packages/domain` imports anything from outside its own folder, which is kept flat, and [`tests/boundary.test.ts`](../tests/boundary.test.ts) proves that it does.
