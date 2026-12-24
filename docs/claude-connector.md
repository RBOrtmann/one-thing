# Claude connector

> **Status:** planned for build step 4. Using it from Claude Duet is not yet confirmed. See [Test this first](#test-this-first).

The app will include a small MCP server, so Claude can read the week's objectives, talk about them and make limited changes. It is added to a Claude account as a custom connector.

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

| Tool | Does | Changes data |
| --- | --- | :---: |
| `get_this_week` | Returns the menu, status, days left, Ableton count, current track and release status | No |
| `get_history` | Returns past weeks, with proof names but no files | No |
| `get_roadmap` | Returns stages, progress and what comes next | No |
| `swap_objective` | Replaces a menu item, within the menu rules | Yes |
| `add_objective` | Adds an objective to the roadmap, by the same rules as the app | Yes |

**Completing an objective is not a tool.** Attaching proof is the point of the app, so it stays with me on the Mac. The connector also can't remove anything or edit history.

## What I could ask

- "What's my one thing this week?"
- "I have 20 minutes. What could I finish?"
- "Swap the distributor task for something in Ableton."
- "Every Thursday evening, check whether I've won the week. If not, suggest the smallest option."

The last one is a routine in Claude Duet. If it proves reliable, it may replace the app's own push notifications.

## Security

- The server requires sign-in through Cloudflare Access and accepts only my account.
- Read tools are marked read-only.
- Claude Duet can act without asking in some cases, so the write tools are limited to small changes that are easy to undo.
- Each change records whether it came from the app or the connector.
- Arguments are validated like any other input. See the [TypeScript guide](typescript.md#validate-everything-that-crosses-a-boundary).
- Results never include file contents, file links, tokens or email addresses.

## Test this first

Claude supports custom connectors, and Claude Duet uses the apps connected to a Claude account. Its help page doesn't say whether that includes custom ones. Before building all five tools:

1. Deploy `get_this_week` with sample data, behind the real sign-in.
2. Add it as a custom connector in Claude, and check it in a normal chat.
3. Ask Claude Duet the same question.
4. Create a routine that uses it, and confirm it runs unattended.

If step 3 or 4 fails, the connector still works in Claude chat, and the app keeps its own push reminders.

## References

- [Custom connectors in Claude](https://support.claude.com/en/articles/11175166-custom-connectors)
- [Getting started with Claude Duet](https://support.claude.com/en/articles/17631495)
- [Securing MCP servers with Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/ai-controls/secure-mcp-servers/)
