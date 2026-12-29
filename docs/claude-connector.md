# Claude connector

> **Status:** the three tools that read are built and tested here, and `get_this_week` works from Claude with my real week. The two that make changes are planned, and wait for my approval. It hasn't been tried in Claude Duet or a routine. See [What was tested first](#what-was-tested-first).

The app includes a small MCP server at `/mcp`, so Claude can read the week, the history and the roadmap, and talk about them. Limited changes are planned. It is added to a Claude account as a custom connector.

## How it fits

```mermaid
flowchart LR
    DUET[Claude Duet] --> MCP[MCP server on Workers]
    CHAT[Claude chat] --> MCP
    WEB[React app] --> API[API on Workers]
    MCP --> UC[Use cases]
    API --> UC
    UC --> RULES[Domain rules]
```

The MCP server calls the same use cases as the web app. It cannot skip a rule, because the rules live below it.

## Tools

| Tool | Does | Changes data | Status |
| --- | --- | :---: | --- |
| `get_this_week` | Returns the menu, status, days left, Ableton count, current track and release status | No | Built |
| `get_history` | Returns the last 52 weeks and what was completed in each, with proof names but no files | No | Built |
| `get_roadmap` | Returns the stages, what is done and what waits for something else | No | Built |
| `swap_objective` | Replaces a menu item, within the menu rules | Yes | Planned |
| `add_objective` | Adds an objective to the roadmap, by the same rules as the app | Yes | Planned |

Asking for the week or the history starts the week if I haven't opened the app yet that week, the same as opening the app does. Nothing else changes.

**Completing an objective is not a tool.** Attaching proof is the point of the app, so it stays with me in the app. The connector also can't remove anything or edit history.

## What I could ask

- "What's my one thing this week?"
- "What did I finish in January, and what should I do next?"
- "I have 20 minutes. What could I finish?"
- "Swap the distributor task for something in Ableton."
- "Every Thursday evening, check whether I've won the week. If not, suggest the smallest option."

The swap needs a tool that is still planned. The last one would be a routine in Claude Duet, which hasn't been tried. The app sends [its own reminders](features.md#weekly-reminders) either way.

## Security

- The server requires sign-in through Cloudflare Access and accepts only my account.
- That sign-in is [separate from the app's](decisions/README.md#22-a-sign-in-of-its-own-for-the-connector). What Claude holds opens `/mcp` and nothing else, so it can't reach the API, proof files or the export. The sign-in lasts two weeks, and then Claude asks for it again. Without this setup, the connector is off.
- Read tools are marked read-only.
- Claude Duet can act without asking in some cases, so the write tools are limited to small changes that are easy to undo.
- Planned with the write tools: each change records whether it came from the app or the connector.
- Arguments are validated like any other input. See the [TypeScript guide](typescript.md#validate-everything-that-crosses-a-boundary).
- Results never include file contents, file links, notes, tokens or my email address. Titles and proof file names are sent as I wrote them.

Tests: [the connector](../apps/api/test/connector.test.ts), [who may use it](../apps/api/test/worker.test.ts).

## What was tested first

One tool went online before the other four, to find out whether Claude can sign in at all.

| Question | Answer |
| --- | --- |
| Can one path of the app have a sign-in of its own? | Yes. Without signing in, `/mcp` gives nothing, and the rest of the app still asks for its usual sign-in |
| Can Claude sign in and read the real week? | Yes, on December 29, 2026, as a custom connector |
| Can Claude Duet use it, and can a routine run it unattended? | Not tried. Nothing depends on it, because the reminders come [from the app](decisions/README.md#26-weekly-reminders-from-the-app-not-from-a-routine) |

## References

- [Custom connectors in Claude](https://support.claude.com/en/articles/11175166-custom-connectors)
- [Getting started with Claude Duet](https://support.claude.com/en/articles/17631495)
- [Securing MCP servers with Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/ai-controls/secure-mcp-servers/)
