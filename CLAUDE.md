# Working in this repository

`SPEC.md` defines v1. `docs/` explains it. If they disagree, ask which is right, then fix both.

## Rules

- Keep `packages/domain` free of framework, database, network and filesystem imports.
- Follow `docs/typescript.md`. No `any`, `!`, `@ts-ignore` or unexplained `as`. Handle every case of a union without `default`.
- Parse all outside data with Zod before it reaches the domain.
- Write tests for domain rules before the code that implements them.
- Work on a branch and open a pull request. Include the test output.
- Follow `docs/workflow.md` to review and merge. Once checks pass, have the `reviewer` agent review the pull request. Don't review your own work in its place.
- Merge only when that page allows it. If a change is on its approval list, stop and ask the owner.
- Build only what the current step in `SPEC.md` calls for.
- Never commit secrets, audio, uploaded proof or personal details, such as the owner's name, artist name or email address.

## Documentation is part of the change

Update the docs in the same pull request as the code:

| When this changes | Update |
| --- | --- |
| Behavior or rules | `docs/features.md` |
| A screen, token or component | `docs/design.md`, with a new screenshot |
| Structure, data, ports or hosting | `docs/architecture.md` and its diagrams |
| Claude connector tools or access | `docs/claude-connector.md` |
| Compiler, lint or coding rules | `docs/typescript.md` |
| Checks, review or merge rules | `docs/workflow.md` |
| A significant technical choice | A new entry in `docs/decisions/README.md` |
| Setup, commands or progress | `README.md` |

- Use Mermaid for diagrams, because GitHub renders it and changes show up in diffs. Check that each one renders.
- Put images in `docs/images/` and write useful alt text.
- Say clearly whether something is planned or built. Remove the "planned" label only when it works and is tested.
- Use sample data in screenshots, never real files or account details.
