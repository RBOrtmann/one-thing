# TypeScript guide

> **Status:** adopted for all code, and enforced by `npm run check` and CI. The settings and examples here were tested with TypeScript 7.1.2 for type checking, TypeScript 6.0.3 for linting, typescript-eslint 8.77 and Zod 4.6.

The goal is to make wrong states impossible to write down, so the compiler finds mistakes before a test or a user does.

Types can't check data that arrives while the app is running, and they can't prove a rule is correct. Validation covers the first gap, and tests cover the second.

## Model states as discriminated unions

Each state has its own shape, identified by one literal field. A won week always has a winning completion, and an open week never does.

```ts
declare const brand: unique symbol;
type Brand<T, Name extends string> = T & { readonly [brand]: Name };

export type WeekId = Brand<string, "WeekId">;
export type CompletionId = Brand<string, "CompletionId">;
export type FileRef = Brand<string, "FileRef">;
export type WebLink = Brand<string, "WebLink">;

export type Week =
  | { readonly status: "open"; readonly id: WeekId }
  | { readonly status: "won"; readonly id: WeekId; readonly wonBy: CompletionId }
  | { readonly status: "missed"; readonly id: WeekId };
```

**Avoid** one shape with optional fields, such as `{ status: string; wonBy?: string }`. It allows a won week with no winner.

## Narrow, and handle every case

Switch on the literal field. Inside each case, TypeScript knows the exact shape. Leave out `default`, so adding a new state produces an error everywhere it isn't handled.

```ts
export function describeWeek(week: Week): string {
  switch (week.status) {
    case "open":
      return "Still open";
    case "won":
      return `Won by ${week.wonBy}`;
    case "missed":
      return "Nothing this week";
  }
}
```

## Put rules in the types where it is simple

"No completion without proof" is a type, not only a test. `NonEmpty` rejects an empty list.

```ts
type StoredFile = { readonly file: FileRef; readonly originalName: string; readonly size: number };

export type Proof =
  | ({ readonly type: "audio"; readonly waveform: readonly number[] | null } & StoredFile)
  | ({ readonly type: "archive"; readonly entries: readonly string[] } & StoredFile)
  | ({ readonly type: "document" } & StoredFile)
  | { readonly type: "link"; readonly url: WebLink }
  | { readonly type: "note"; readonly text: string };

export type NonEmpty<T> = readonly [T, ...T[]];

export type Completion = {
  readonly id: CompletionId;
  readonly proofs: NonEmpty<Proof>;
};
```

Rules that depend on dates or history, such as the Ableton minimum, belong in tested functions. Don't encode them in clever types.

## Return expected failures

Proof of the wrong type is a normal outcome, so return it as a value the caller must handle. Throw only for bugs and broken infrastructure.

```ts
export type Result<T, E> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export type CompleteError =
  | { readonly code: "week_closed" }
  | { readonly code: "not_on_menu" }
  | { readonly code: "proof_type_not_accepted"; readonly type: Proof["type"] };
```

## Keep IDs from being mixed up

`WeekId` and `CompletionId` are both strings when the app runs, but the compiler treats them as different types. Create each one in a single checked function.

```ts
const isoWeek = /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/;

export function parseWeekId(input: string): Result<WeekId, { readonly code: "invalid_week" }> {
  if (!isoWeek.test(input)) return { ok: false, error: { code: "invalid_week" } };
  // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- the only place a WeekId is made, after the check above
  return { ok: true, value: input as WeekId };
}
```

## Validate everything that crosses a boundary

A type annotation on outside data is only a promise. Treat it as `unknown`, parse it with Zod, and derive the type from the schema so the two can't drift apart.

```ts
import { z } from "zod";

const ProofInput = z.discriminatedUnion("type", [
  z.object({ type: z.literal("upload"), uploadId: z.uuid() }),
  z.object({ type: z.literal("dropbox"), link: z.url({ protocol: /^https$/ }) }),
  z.object({ type: z.literal("note"), text: z.string().trim().min(1) }),
]);

export const CompleteObjectiveInput = z.object({
  objectiveId: z.string().min(1),
  proofs: z.tuple([ProofInput], ProofInput),
});

export type CompleteObjectiveInput = z.infer<typeof CompleteObjectiveInput>;
```

| Boundary | Parse |
| --- | --- |
| API requests and MCP tool calls | Every body, parameter and argument |
| Database | Every row, before it becomes a domain object |
| Dropbox | Every response |
| Configuration | Once, at startup |

Schemas live in the API and adapters. The domain package receives data that is already valid, and does not import Zod.

## Two TypeScript versions

TypeScript 7 checks the types. ESLint uses TypeScript 6, because typescript-eslint doesn't support 7 yet. Package aliases keep them side by side:

```json
{
  "devDependencies": {
    "@typescript/native": "npm:typescript@~7.1",
    "typescript": "npm:@typescript/typescript6@~6.0"
  }
}
```

- `tsc` runs TypeScript 7. `tsc6` runs TypeScript 6.
- Tools that import `typescript`, including typescript-eslint, get version 6.
- CI prints `tsc --version` and fails if it isn't 7, so a dependency change can't swap them unnoticed.

When typescript-eslint supports TypeScript 7, delete both aliases and install `typescript` normally.

## Settings

Compiler options, in [`tsconfig.base.json`](../tsconfig.base.json):

```json
{
  "strict": true,
  "noUncheckedIndexedAccess": true,
  "exactOptionalPropertyTypes": true,
  "noImplicitOverride": true,
  "noPropertyAccessFromIndexSignature": true,
  "noFallthroughCasesInSwitch": true,
  "verbatimModuleSyntax": true,
  "erasableSyntaxOnly": true,
  "isolatedModules": true
}
```

The domain package has its own `tsconfig.json` with no browser or Node types, so code such as `fetch` or `process` does not compile there. [`tests/exceptions.test.ts`](../tests/exceptions.test.ts) stops a file from adding them back with a reference comment.

ESLint, in [`eslint.config.js`](../eslint.config.js), uses typescript-eslint's `strictTypeChecked` and `stylisticTypeChecked` sets, plus:

```js
export const rules = {
  "@typescript-eslint/switch-exhaustiveness-check": [
    "error",
    {
      allowDefaultCaseForExhaustiveSwitch: false,
      considerDefaultExhaustiveForUnions: false,
      requireDefaultForNonUnion: true,
    },
  ],
  "@typescript-eslint/no-unsafe-type-assertion": "error",
  "@typescript-eslint/strict-boolean-expressions": "error",
  "@typescript-eslint/consistent-type-definitions": "off",
};
```

`reportUnusedDisableDirectives` is set to `"error"` as well, and numbers are allowed in template strings.

## What stops a mistake

| Mistake | Caught by |
| --- | --- |
| Completion with no proof | Compiler, and Zod for incoming requests |
| Won week with no winner | Compiler |
| Reading `wonBy` without checking the status | Compiler |
| Passing a completion ID as a week ID | Compiler |
| A new state that some code doesn't handle | ESLint |
| `any`, `!`, or an unsafe `as` | ESLint |
| A promise nobody waits for | ESLint |
| A framework, adapter or Node import in the domain | ESLint |
| Bad data from outside | Zod |
| A rule that is wrong | Tests |

CI runs the type check, ESLint and tests on every pull request, and all must pass.

## Exceptions

Turning a rule off needs a comment on that line explaining why it is safe. Never turn one off for a whole file. A test checks both. `@ts-ignore` is not allowed. `@ts-expect-error` is only for tests that prove the compiler rejects something.
