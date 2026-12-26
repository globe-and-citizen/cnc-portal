# Feature Documentation Guide

**Status:** Current — applied to every canonical product feature user story

**Last updated:** 2026-10-03

**Purpose:** Define the canonical, reviewable documentation contract for CNC Portal features

## Purpose

A **module** groups related product capabilities and owns their shared product model. An optional **submodule** groups related features
within that module when it makes the functional boundaries clearer. A **feature** is an observable capability that lets an actor achieve a
distinct outcome. A feature uses a `FEAT-*` identifier. Its default user story has a distinct `US-*` identifier and the same title; its
`AC-US-*` criteria define independently verifiable outcomes. One feature can contain multiple stories. A module can contain several
features. Reference stories link behaviour owned elsewhere and do not create a duplicate feature contract.

A module README owns its stories, criteria, coverage and review evidence. It is not an implementation manual or delivery history. Code and
tests are executable evidence; issues, pull requests and Git preserve active work and history.

## Feature Eligibility and Grouping

Document accepted or explicitly proposed capabilities, including planned, incomplete and accessible behaviour. Ground intent in product
decisions; identify unresolved scope and do not treat an implementation detail, a route, or a UI click as a feature. Give each feature a
coherent observable result; each story identifies its actor and goal. Do not duplicate it by access channel. Distinguish intended release,
implementation, test coverage, current access and human acceptance.

For current-access claims inspect navigation, linked routes, meaningful actions, access guards and role conditions. Exclude placeholders,
development playgrounds, error and access-denied pages, orphaned routes and technical mechanisms as standalone product features unless they
serve an independently observable product goal. A planned feature need not already have a reachable route.

The [Product Feature Catalogue](../features/README.md) lists modules and their existing stories as candidate features, with intended scope
and status. Validate the grouping before treating every historical story as a separate feature; mark ambiguous and proposed scope
explicitly. The existing navigation-derived inventory records access at module level, not proof of each feature's availability.

When a subject also has shared runtime behaviour, keep product outcomes in the module README and architectural behaviour under
`docs/implementation/` according to the [Implementation Documentation Guide](./implementation-documentation-guide.md).

## Documentation Ownership

| Information                                               | Canonical owner                                |
| --------------------------------------------------------- | ---------------------------------------------- |
| Module and feature catalogue and current-access inventory | `docs/features/README.md`                      |
| Product intent, journeys, and acceptance criteria         | `docs/features/<module>/README.md`             |
| Backoffice module journeys                                | `docs/features/backoffice/<module>/README.md`  |
| Complex feature-specific rules                            | A focused file beside the feature README       |
| Shared architectural capability                           | `docs/implementation/<capability>/README.md`   |
| Current smart-contract behaviour                          | `docs/contracts/features/<contract>/README.md` |
| Platform-wide engineering standards                       | `docs/platform/` or `.github/` guides          |
| Executable behaviour and regression proof                 | Code and tests                                 |
| Architectural decisions and trade-offs                    | [`docs/adr/`](../adr/README.md)                |
| Active delivery and history                               | GitHub issues, pull requests, and Git          |

Product and contract documentation remain separate even when they share a name. For example, `docs/features/vesting/README.md` owns the
portal journey, while `docs/contracts/features/vesting/README.md` owns the Solidity behaviour that supports it.

## Cross-Domain Story Relationships

A movement or policy can affect several features without making every feature the owner of the same user action. Describe the relationship
where its result is observable and link the other canonical story. Use these relationship types:

| Relationship         | Owning story                                                                       | Other domain's responsibility                                                      |
| -------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Transfer handoff     | The initiating domain owns the action, authorization, amount, and fees.            | The receiving domain owns the credited balance, availability, and its own history. |
| Orchestrated journey | The domain that offers the end-to-end goal owns order, partial failure, and retry. | Each participating domain retains the rules for its own operation.                 |
| Shared policy        | The policy's canonical technical or product owner defines the common rule once.    | Each affected feature states its independently observable result or restriction.   |
| Derived projection   | The reporting domain owns reconciliation and presentation of source evidence.      | Source stories retain the operation; reporting does not create another transfer.   |

Record the relationship type, linked story IDs, and the distinct outcome under each affected story's dependencies or a short
`Cross-domain relationship` note. Use a focused flow map when several stories participate; its rows link canonical AC owners rather than
copying criteria. A shared component or contract method alone does not merge distinct actor goals into one story. Conversely, one movement
can prove criteria in its initiating and receiving stories without being executed twice. A reporting projection should identify the same
source operation across feeds so that it does not create duplicate accounting entries.

For a Bank transfer to Expense or Payroll, `US-ACCOUNTS-BANK-002` owns the transfer and its fee. The destination funding story owns the
account balance and spendability. A direct wallet deposit has no Bank initiation story, so the destination funding story owns that path. The
[internal-transfer UC scenarios](../features/accounting/journal-entry-catalogue.md#uc-treasury-001--internal-company-pocket-transfer) record
these links as a concrete example, with reciprocal references in each participating story.

## Location and Naming

- Create one directory per client module: `docs/features/<kebab-case-module>/`. Preserve existing paths and identifiers during migration.
- Create dashboard module documentation under `docs/features/backoffice/<kebab-case-module>/`; group its related features there.
- Treat `docs/features/README.md` and `docs/features/backoffice/README.md` as catalogue and navigation entry points, not as substitutes for
  module READMEs.
- Name the canonical entry point `README.md` with this exact casing.
- Keep the whole product journey in that README rather than splitting user stories by application layer. Functional submodules organize
  features within the module; they do not require separate directories or documents.
- Add focused sibling documents only when a rule, API, or operational flow would make the README difficult to review.
- Link focused documents from the relevant story; do not repeat their detailed content.
- Link shared architectural behaviour to its implementation owner; do not copy components, invariants, or runtime failure paths into the
  product journey.
- In product documentation, call the user-facing workspace a **company**. Use _team_ only when paired with _company_ to identify a technical
  model, API, source identifier, or `/teams` route; do not use it as the product-facing name of the workspace.

## Human Review Contract

Acceptance criteria are the centre of feature review. Their checkboxes record verified implementation, while the story status and
`Last reviewed` record human product validation.

- Organize every story's criteria under `Happy Path`, `Business Rules`, and `Edge & Error Cases` so normal outcomes, invariant rules, and
  exceptional behaviour can be reviewed separately.
- One criterion describes one cohesive observable functional outcome: what the actor can accomplish or what domain or system result follows.
- One criterion may instead describe one independently verifiable business rule.
- Keep every criterion atomic and cohesive, testable, concise, unambiguous, and focused on the required outcome rather than its
  implementation.
- Every criterion must produce a clear pass or fail result.
- A criterion must remain true when the interface is visually redesigned without changing product behaviour.
- UI and UX choices do not belong in feature acceptance criteria. Keep component types, layout, styling, exact copy, animations,
  breakpoints, and interaction presentation in their dedicated design, accessibility, or quality scope.
- `[x]` means current code, runtime behaviour, or tests confirm that the criterion is implemented.
- `[ ]` means the criterion is incomplete or has not yet been verified against current evidence.
- A story remains `🚧 In Progress` while any criterion is unchecked.
- Once every criterion is checked, the story moves to `🧪 Validation` until a reviewer completes the product journey.
- A story is `✅ Done` only when every criterion is checked and human validation has passed.
- Editorial changes do not change the `Last reviewed` date.
- A behaviour change resets the affected criteria to `[ ]` and moves the story to `🚧 In Progress` until the implementation is verified
  again.
- The review date changes only after the affected behaviour has been reviewed again.

### Acceptance-Criterion Traceability

Give every acceptance criterion a stable ID using `AC-<user-story-id>-<two-digit-sequence>`. Keep the sequence local to the story, allocate
each number exactly once, and never renumber or reuse an ID after it has been assigned. The ID remains attached to the criterion when the
criterion moves between categories or changes position within its story.

```markdown
- [x] `AC-US-FEATURE-001-01` A matching operation retains all of its journal lines.
```

Keep representative test titles focused on observable behaviour and write them as concise declarative present-tense phrases. Do not prefix
them with `should`: the test API already supplies that meaning.

When one test directly represents exactly one canonical identifier, put that identifier in the title instead of a coverage comment. Use the
most specific identifier available: prefix the test title with the acceptance ID when it represents one criterion, or prefix the enclosing
suite title with the user-story ID when the suite represents one story:

```typescript
it("[AC-US-FEATURE-001-01] retains every line of a matching JournalEntry", () => {
  // Test the observable criterion.
});
```

When one coherent test proves two or more canonical identifiers, keep the title readable and declare the IDs in a structured `Covers`
comment immediately above the smallest representative test. Do not use a `Covers` block for a single ID. For E2E journeys, put a single
user-story ID in the enclosing suite title or equivalent metadata; prefix a path title with its single acceptance ID, and use this `Covers`
form only when the path proves multiple criteria:

```typescript
describe("[US-FEATURE-001] Matching entries", () => {
  /**
   * Covers:
   * - [AC-US-FEATURE-001-01]
   * - [AC-US-FEATURE-001-02]
   */
  it("retains every line of a matching JournalEntry", () => {
    // Test the observable criterion.
  });
});
```

One criterion may have more than one representative test when distinct success and failure paths are necessary, but do not tag every
low-level test that happens to exercise the same code. An ID prefix or `Covers` block is traceability metadata, not evidence by itself. Keep
it adjacent to the assertions that prove the outcome, and remove or update it whenever that test stops proving the criterion. Never add an
acceptance ID merely to make the coverage report discover it.

Every criterion has an ID even when no representative automated test exists. A test reference records evidence, not comprehensive coverage,
and it does not replace the criterion's observable outcome, checkbox state, implementation evidence, or required human validation.

Run `npm run report:acceptance-coverage -- --feature <feature-slug>` to write a local Markdown report under `reports/acceptance-coverage/`.
Omit `--feature` for the complete repository audit. The Git-ignored report inventories every statically declared test, separates mapped and
unmapped test files, and groups representative `AC-US-*` references by frontend, backend, contract, dashboard, and E2E test layer. A direct
US/AC marker provides story or representative criterion traceability. A test path linked from canonical Implementation Evidence provides
feature-level support only, and the report labels that weaker mapping explicitly. Tests linked only from canonical contract or shared
implementation documentation remain visible as technical-only support instead of being attributed to a product feature. The report derives
evidence from tracked test files; it does not infer whether an unreferenced criterion needs automation or whether the latest test run
passed. Use the generated feature overview for breadth across layers; use the per-story tables below it when deciding whether a specific
criterion has the expected kind of representative evidence.

#### Discovering Undocumented Behaviour from Tests

Feature-only and technical-only tests are a review queue, not proof that documentation is complete or incomplete. For each test without a
direct product identifier, inspect its assertions, the exercised implementation, the reachable journey, and the existing criteria:

1. If it proves an existing criterion, attach the ID only to the smallest representative test; do not tag every incidental regression test.
2. If it exposes a stable user-visible outcome or independently verifiable business rule that is absent from the feature contract, revise
   the owning criterion or add a new criterion with the next unused stable ID.
3. Create a new user story only when the behavior represents a distinct actor goal and user-visible benefit, not merely another test case,
   endpoint, component state, or contract branch.
4. If the test protects shared runtime or implementation detail, keep it under implementation or contract documentation without creating a
   product promise.
5. If the expectation is stale, accidental, unreachable, or inconsistent with the intended journey, investigate the test or implementation
   instead of documenting it as required behavior.

The generated documentation-review queue includes behavior samples to support this audit. Test titles are discovery hints; only verified
current behavior and product intent justify changing a canonical US or AC.

### Story Statuses

| Status           | Meaning                                                    |
| ---------------- | ---------------------------------------------------------- |
| `📝 Draft`       | The target behaviour is being defined                      |
| `🚧 In Progress` | At least one criterion is incomplete or unverified         |
| `🧪 Validation`  | Every criterion is implemented; human review is incomplete |
| `✅ Done`        | Every criterion is implemented and has passed human review |
| `🔗 Reference`   | Another feature owns the detailed behaviour and validation |

Do not use `✅ Done` as a synonym for "code exists" or "automated tests pass."

## Required Structure

Every canonical module README follows this order. Existing file paths and story anchors remain stable; do not move or renumber them merely
to match the generic skill template.

### 1. Title and Scope

Start with the module name and `— User Stories`. Record the scope and the last behaviour review.

```markdown
# Module Name — User Stories

**Scope:** The complete journey covered by this document

**Last reviewed:** YYYY-MM-DD

These acceptance criteria follow the
[feature documentation review contract](../../platform/feature-specification-guide.md#human-review-contract).
```

Use `Last reviewed`, not `Last updated`: an editorial change must not imply that the product was retested.

### 2. Product Model or Terminology

Explain only the concepts a reviewer must understand before following the journey. Include:

- the feature's core business model;
- actor and permission distinctions;
- version or legacy boundaries;
- off-chain and on-chain boundaries when they affect the user;
- terms whose product meaning differs from everyday usage.

Omit generic platform terminology. Link to its existing owner instead.

### 3. Lifecycle

Present the main journey in the order a user or tester encounters it.

- Use a short numbered list for a linear journey.
- Use Mermaid for meaningful states, branches, or cross-system interactions.
- Keep one diagram focused on one review question.
- Do not add a diagram when the same relationship is clearer as a short list.

### 4. Status Overview

Summarize the module's features and reference stories before the detailed stories.

| User Story     | Feature            | Actor      | Status         | Intended Scope |
| -------------- | ------------------ | ---------- | -------------- | -------------- |
| US-FEATURE-001 | Observable outcome | Main actor | 🚧 In Progress | Not assessed   |

Use stable IDs. Do not reuse or silently renumber an ID after it has been referenced by code, tests, issues, or documentation.

List the status overview rows and detailed user-story sections in the same ascending stable user-story-ID order, including stories nested
under submodules. A lifecycle can show the actual journey and its branches, but it must not change that documentation order.

The module status overview is the authoritative delivery-state record for each story; the catalogue mirrors it for navigation. It records
implementation and human-validation progress, not planning priority or estimation. Detailed stories do not repeat their status after the
acceptance criteria.

#### Test Coverage Overview

Every canonical feature with owned acceptance criteria has a separate table immediately after the status overview. Do not add test state to
the product `Status` column: delivery, representative automated evidence, E2E scope, and the latest execution result are different facts.
Reference-only stories without owned criteria remain in the product status overview but do not receive invented criteria or coverage rows.
Keep draft stories visible in the coverage overview as `📝 Draft` with the missing product or proof-boundary decision; do not assign a
speculative proof target before the responsible implementation layer is decided.

```markdown
| User Story     | Main Journey  | Coverage Target | Gaps |
| -------------- | ------------- | --------------- | ---- |
| US-FEATURE-001 | ✅ Integrated | ✅ 5/5 met      | —    |
```

- `Main Journey` states whether the primary user path is integrated, mocked, planned, blocked, or not required. `Not required` is valid when
  the story's required proof lives in another layer, including a backoffice capability without a client E2E path. `✅ Integrated` means the
  browser crosses every boundary required by that path; a seeded, stubbed, or snapshot-provided dependency is not a validated user action.
- `Coverage Target` counts each criterion once, and only when all of its required proof obligations are met, against the story's complete
  criterion count. Do not mark a story partial merely because intentionally mocked or layer-specific criteria are not integrated.
- `Gaps` identifies criteria whose required proof is absent or insufficient. Keep their full `AC-US-*` IDs. For a run of at least three
  consecutive missing criteria, show an inclusive range with full IDs at both ends, such as `AC-US-FEATURE-001-02`–`AC-US-FEATURE-001-05`.
  List isolated criteria and shorter runs as individual full IDs, in ascending order. Use `—` when every target is met, and state the
  unresolved decision directly for a draft story.
- Store the evidence distribution, owning `E2E-PATH-*`, detailed test-file mapping, latest pass/fail result, and run artifacts in the
  generated coverage report, CI, or a test-run record rather than duplicating them in this durable summary.

Keep one row per owned story in the same stable-ID order as the status overview and refresh it when representative test references or E2E
boundaries change. A missing direct test reference is a traceability gap, not proof that the product behaviour is absent. Do not infer a
passing current run from this table.

Before the detailed stories, link to the [shared proof-strategy registry](../testing/proof-strategies.md). It defines each stable `PS-*`
identifier once, with its proof obligation, required evidence, and rationale. Feature READMEs must not copy or override the registry. An AC
may reference several IDs when its obligations can fail independently; every ID is required, not an alternative. A frontend and backend
unit-test pair never implies an integrated browser/API proof; choose an explicit integrated ID when the hand-off is part of the outcome.

For every non-reference story whose proof boundary is defined, add a compact table after its acceptance criteria and before its
dependencies. Use one row per AC–strategy obligation, including repeated AC IDs when several strategies are required. `Current Evidence` is
the complete AC-level inventory on every row, while `Status` evaluates only the strategy on that row. An unresolved draft may defer its
per-criterion proof strategy until its product and implementation boundary are decided; identify that decision explicitly in the overview
and known gaps:

```markdown
#### Test Coverage

| Acceptance Criterion   | Proof Strategy      | Current Evidence         | Status          |
| ---------------------- | ------------------- | ------------------------ | --------------- |
| `AC-US-FEATURE-001-01` | `PS-BACKEND`        | Integrated E2E + Backend | ✅ Met          |
| `AC-US-FEATURE-001-01` | `PS-API-INTEGRATED` | Integrated E2E + Backend | ✅ Met          |
| `AC-US-FEATURE-001-02` | `PS-BROWSER`        | Mocked browser           | ✅ Met          |
| `AC-US-FEATURE-001-02` | `PS-BACKEND`        | Mocked browser           | ⚠️ Insufficient |
| `AC-US-FEATURE-001-03` | `PS-BACKEND`        | None linked              | ❌ Missing      |
```

- Identify the code layers that make a decision, enforce a rule, or own a state transition required by the criterion. A layer that only
  transports data is a participant, not automatically an owner; represent a material hand-off through an integrated strategy instead. If the
  backend owns an AC rule, authorization decision, or persisted result, include `PS-BACKEND`. If a contract owns an on-chain rule or state
  transition, include `PS-CONTRACT`. Their focused tests remain mandatory even when an integrated journey also proves the boundary. Do not
  infer either ownership solely from the presence of an API or chain in the journey.
- For frontend-owned behavior, select a focused frontend test for an independently failing local rule, a mocked-browser test for a user
  interaction or controlled error, or integrated E2E when the real API or chain hand-off is essential to the outcome. Do not make frontend
  tests mandatory for backend-only or contract-only ACs. An integrated test need not be duplicated by a frontend unit test unless a distinct
  client rule needs targeted proof. Dashboard behavior follows the same distinction with its dashboard strategies.
- A strategy's `Proof Obligation` identifies one focused rule, browser behavior, or integration boundary. `Required Evidence` states the
  test type that must directly prove it: `Integrated E2E`, `Mocked browser`, `Frontend`, `Backend`, `Contract`, or `Dashboard`. Several
  strategy IDs on one AC form a conjunction, not alternatives or an implicit hierarchy of tests.
- A strategy's `Proof Rationale` names the rule or boundary failure that the required evidence must detect. It explains why that proof level
  is necessary instead of restating the criterion or merely listing the implementation stack.
- `Proof Strategy` references one definition from the shared registry. Duplicate AC–strategy pairs and undefined IDs are invalid. All rows
  for one AC are conjunctive; count that AC as met only when every row is `✅ Met`. For an individual unchecked criterion whose
  product/proof boundary is still undecided, use `Decision pending` instead, with `None linked` and `📝 Pending`; record the missing
  decision in Known Gaps and replace this exception once it is settled.
- `Current Evidence` is derived from direct representative `AC-US-*` references. `Integrated E2E` and `Mocked browser` come from the
  Playwright suite's `@integrated` or `@mocked` classification. Show **all** linked test types for the AC on every strategy row, even when a
  type does not satisfy that row's obligation. `None linked` means no representative reference is registered for the AC. Do not confuse this
  static inventory with assertion quality or the latest passing test run.
- `Status` is `✅ Met` when every required proof is present, `⚠️ Insufficient` when some proof exists but a required boundary is absent, or
  `❌ Missing` when no representative proof is linked. Use `🔎 Unverified` when the required static labels are present but the test
  assertions have not yet been examined against the complete outcome; this does not count as met in the overview.
- Coverage status records traceability against the planned test boundary, not whether the latest run passed. Keep current execution results
  in CI or the generated local report.
- Review the representative assertions before counting a direct identifier as proof. If the assertion does not establish the criterion,
  correct its marker or the test; do not use a coverage row to launder a weak reference into `✅ Met`. Until that correction is made,
  `⚠️ Insufficient` may conservatively override a complete static label match; list the criterion and the assertion gap in the feature's
  known gaps so the downgrade is auditable. Do not upgrade `🔎 Unverified` to `✅ Met` without that assertion review.

If a criterion contains outcomes that can pass or fail independently, need different responsibility owners, or require different evidence,
split it before assigning the proof strategy. Keep a transversal criterion intact when its layers jointly produce one cohesive observable
outcome, then name every owning layer and the boundary risk explicitly.

### 5. Features and User Stories

A module can group related features into optional functional submodules. Add a submodule when it clarifies a meaningful product boundary,
not solely to impose another level. Provide a short navigation table linking each submodule and its features before the detailed stories.
Keep the product model, status and coverage overviews at module level, and keep one canonical owner for each feature.

For a feature directly under a module, use a level-two `FEAT-<MODULE>-<three-digit-number>` heading and nest its default story under a
level-three `US-*` heading. For a feature in a submodule, use a level-two `Submodule: <name>` heading, a level-three
`FEAT-<MODULE>-<SUBMODULE>-<three-digit-number>` heading and a level-four `US-*` heading. Nest the story's acceptance criteria and coverage
one level below that story. Use the same title for the feature and its default story. Additional distinct actor goals may use additional
stories under the same feature. List reference-only stories separately and link to the owning feature rather than duplicating criteria. A
historical story may still require product review before its feature boundary is final.

For a feature in a submodule, derive its single story and acceptance criteria from the complete feature root: for example,
`FEAT-ACCOUNTS-BANK-001`, `US-ACCOUNTS-BANK-001`, and `AC-US-ACCOUNTS-BANK-001-01`. Without a submodule, use `FEAT-<MODULE>-<FEATURE>`,
`US-<MODULE>-<FEATURE>`, and `AC-US-<MODULE>-<FEATURE>-<CRITERION>`. Use a three-digit feature number, unique within the complete module and
submodule prefix, and preserve assigned numbers when regrouping features.

When adding a second story, migrate the first story and its criteria to numbered story suffixes, update known references and anchors, and
retain unmigrated requirements. When an approved change moves a feature into a submodule, update its derived story and criterion IDs and
known consumers, including catalogue entries, links, tests and traceability references; check for collisions and report unverifiable
consumers. Keep existing CNC IDs otherwise. Existing prefixes and shorter legacy numbers remain valid for modules not migrated; for example
`US-EL-01` remains under `FEAT-EL-001`. Never infer product scope or acceptance from an identifier change.

Put each part of the user-story sentence on its own source line and rendered line.

```markdown
## FEAT-FEATURE-001: Perform an Observable Action

**Intended scope:** Not assessed

**Specification status:** Not assessed

### US-FEATURE-001: Perform an Observable Action

**As a** permitted actor\
**I want to** perform one product action\
**So that** I obtain one user-visible benefit

#### How It Works

1. Describe the journey only when the criteria need this context.

#### Acceptance Criteria

##### Happy Path

- [ ] One observable successful outcome.

##### Business Rules

- [ ] One independently verifiable authorization, limit, or domain rule.

##### Edge & Error Cases

- [ ] One observable boundary, invalid-input, unavailable-state, failure, or recovery outcome.

**Dependencies:** US-FEATURE-000 or a named current capability
```

For a feature grouped in a submodule, use the deeper hierarchy below. The criteria categories use level-six headings:

```markdown
## Submodule: Bank

### FEAT-ACCOUNTS-BANK-001: Fund the Bank

#### US-ACCOUNTS-BANK-001: Fund the Bank

##### Acceptance Criteria

###### Happy Path

- [ ] `AC-US-ACCOUNTS-BANK-001-01` One observable successful outcome.

###### Business Rules

- [ ] One independently verifiable authorization, limit, or domain rule.

###### Edge & Error Cases

- [ ] One observable boundary, invalid-input, unavailable-state, failure, or recovery outcome.

##### Test Coverage

Record the existing proof strategy and evidence for each criterion.
```

`How It Works` is optional. Use it for a multi-step interaction, not to repeat the acceptance criteria.

### 6. Human Validation

For reviewed stories, state when and against what the feature was reviewed. Keep this statement short; checked criteria remain the
implementation record, while this statement and `✅ Done` record the human product review.

```markdown
## Human Validation

Validated on YYYY-MM-DD against the reviewed portal behaviour, relevant system boundaries, and
the implementation evidence below.
```

If only part of the feature was reviewed, name the stories or release boundary explicitly.

### 7. Implementation Evidence

Link to the smallest useful set of current sources:

- primary page or entry point;
- orchestration composable or service;
- business-rule utility when relevant;
- backend route or controller when relevant;
- current smart contract for on-chain behaviour;
- representative behaviour or integration tests.

Evidence links prove where behaviour comes from. They do not turn the feature README into a file inventory.

When an evidence-linked behavioural source changes, put this line directly below the `## Implementation Evidence` heading after reviewing
the evidence:

```markdown
**Implementation evidence reviewed against:** `<full immutable commit SHA>`
```

This SHA is a technical attestation of the source revision inspected. It does not replace the `Last reviewed` human-validation date or add
release history to the feature contract. When the journey and criteria remain current, update the attestation without adding review-history
prose to evidence labels.

### 8. Related Documentation and Known Gaps

Link contract behaviour, focused feature rules, API references, or another feature that owns a referenced story.

Record a known gap only when it is verified against current behaviour. Describe the observable impact. A GitHub issue may track remediation,
but it is not evidence that the gap exists.

Omit `Known Gaps` when no gap has been verified.

## Acceptance-Criteria Quality

Acceptance criteria define the functional contract of the feature, not its UI or UX specification. Cover the functional dimensions that
materially affect the story:

- primary business action and resulting state;
- roles and authorization;
- validation limits and business boundaries;
- lifecycle transitions and persisted outcomes;
- cancellation, failure, retry, and idempotency guarantees;
- state refresh or on-chain reconciliation outcomes;
- API, contract, or system results.

For every user story, organize the criteria into these categories:

1. `Happy Path` — expected behaviour when the feature is used normally and succeeds.
2. `Business Rules` — functional constraints, permissions, limits, and domain rules that must always hold.
3. `Edge & Error Cases` — boundaries, invalid inputs, unavailable states, failures, and other exceptional scenarios.

The core rule is: **one acceptance criterion equals one cohesive observable behaviour or one independently verifiable business rule.** Each
criterion must be:

- **Atomic and cohesive:** express one pass-or-fail decision; do not combine independent rules, but do not create a separate checkbox for
  every attribute of the same result.
- **Testable:** a developer or QA reviewer can determine whether it passes or fails.
- **Concise:** prefer one clear sentence.
- **Unambiguous:** state the expected behaviour explicitly.
- **Outcome-focused:** describe what the system must do, not how it is implemented.

For example, do not combine every duration constraint into one criterion:

```markdown
- [ ] Duration must be positive, use 10-minute increments, not exceed 24 hours, and respect the daily allowance.
```

Write each independently verifiable rule separately:

```markdown
- [ ] Duration must be greater than 0.
- [ ] Duration must use 10-minute increments.
- [ ] Duration cannot exceed 24 hours.
- [ ] Duration cannot exceed the daily allowance.
```

Group attributes when they form one functional result, such as one response contract, transaction payload, signature domain, state
transition, or invariant. They must be reviewed together, supported by the same evidence, and share the same implementation status. For
example, avoid turning each field of the same history record into a separate criterion:

```markdown
- [ ] Payroll history exposes the claim status.
- [ ] Payroll history exposes the total duration.
- [ ] Payroll history exposes the token amounts.
```

Prefer one cohesive result:

```markdown
- [ ] Payroll history exposes each claim's status, total duration, and token amounts.
```

Keep criteria separate when one part can meaningfully pass while another fails, the parts need different evidence, or their implementation
checkboxes differ. A useful test is: **if one part fails, can the other parts still be accepted as implemented?** If yes, split them; if no,
group them.

Do not use Given/When/Then unless a scenario is too complex or ambiguous to express as a clear single-line criterion. Keep important edge
cases inside the owning user story instead of creating separate stories solely for error scenarios.

A screen may be the observation surface, but the criterion must state the function rather than its presentation. For example:

- Functional: "An invalid claim is rejected without changing the weekly claim."
- UI/UX-specific: "The submit button is disabled and a red error toast is displayed."

The second statement may belong in a design or interaction test, but it is not a feature acceptance criterion. The functional rule should
survive changes to components, layout, wording, styling, or responsive presentation.

Tag system-side checks with a concise marker such as `_(API)_`, `_(contract)_`, or `_(system)_`, then state how a reviewer can observe the
functional result.

Avoid criteria that merely name an internal component, store, library, or function. Link those details under Implementation Evidence unless
the implementation choice is itself a product constraint.

## Progressive Disclosure

There is no line-count target. A feature README is as short as possible while still covering the complete reviewable journey.

Move a subject into a focused sibling document when it needs extensive examples, data shapes, or edge-case explanation. Keep a short rule
and a link in the parent story. For example, Payroll owns its full reviewable journey in `README.md`; a focused sibling is justified only
when detailed rules would otherwise obscure that journey.

### Table Readability

Use a table when readers need to compare the same short fields across several rows. Keep overview cells to an identifier, a short label, a
status or count, and a link to the detailed section when needed. If a cell needs several sentences or many linked stories, present those
relationships under a descriptive heading as prose or a list. A single narrative row usually reads better without a table.

Preserve every stable ID, relationship, and evidence link when moving detail out of a table. Review the rendered layout rather than setting
a hard source-line limit: Markdown link destinations can make a short visible cell look long in source.

Run `npm run warn:docs-tables` to locate dense tables in tracked Markdown files. It warns once per table when a row has a cell over 120
visible characters, over 260 visible characters across cells, or more than five links. Link destinations do not count toward visible length.
The thresholds are review prompts, not formatting rules: inspect the rendered table and decide whether a list or section makes the
relationships easier to follow. The warning does not fail CI. The CI log contains every finding; it annotates up to ten representative
tables across different files.

Do not duplicate platform security, testing, deployment, formatting, or architecture standards. Reference their canonical guides.

## Diagram Format

This rule applies to every committed documentation file, not only feature READMEs.

- Every diagram must be stored as Mermaid in a fenced `mermaid` block.
- ASCII art, PlantUML, Draw.io, Graphviz, and image-only diagrams are not accepted alternatives.
- Screenshots may illustrate a user interface, but they do not replace the Mermaid source for a flow, state model, sequence, hierarchy, or
  architecture diagram.
- Text code blocks may show commands, data, or directory layouts; they must not model relationships or flows.
- When a changed document contains a non-Mermaid diagram in the edited scope, convert it to Mermaid as part of the same change.

## Change Process

1. Establish the feature’s actor, outcome, product intent, intended scope, module and optional functional submodule. For a current-access
   claim, verify navigation, linked routes, actions and access guards.
2. Inspect the current feature README, product entry points, business rules, tests, and linked contract behaviour.
3. Define or update the lifecycle and stable story boundaries, then order the status overview and detailed stories by ascending stable ID.
4. Write atomic and cohesive functional acceptance criteria under `Happy Path`, `Business Rules`, and `Edge & Error Cases`, including
   material boundaries and recovery outcomes without prescribing UI or UX choices.
5. Check criteria from current implementation evidence, then set `🧪 Validation` or `✅ Done` from the human product-review state.
6. Refresh focused evidence links, their implementation-evidence attestation, and related documentation.
7. Update the catalogue when a module, feature, intended scope or story status changes; update the documentation hub when navigation or
   canonical ownership changes.
8. Keep historical explanations in Git, issues, pull requests, or ADRs rather than the current feature contract.
9. Follow the [Documentation Freshness Policy](./documentation-freshness-policy.md): every changed behavioural source must be linked by, and
   reviewed through, its canonical feature owner in the same pull request. Commit the source before setting the owner's evidence SHA.

## Review Checklist

- [ ] The module README groups related features, identifies useful functional submodules, and describes complete product outcomes.
- [ ] Feature, story and criterion IDs reflect their approved module and submodule roots; known consumers and anchors agree.
- [ ] Current accessibility claims are supported by a user journey; planned scope and unresolved decisions are identified explicitly.
- [ ] Scope, versions, actors, and system boundaries are explicit.
- [ ] The lifecycle is internally coherent, while the status overview and detailed stories are ordered by ascending stable user-story ID.
- [ ] Every story uses `As a`, `I want to`, and `So that` on separate lines.
- [ ] Every story organizes its criteria under `Happy Path`, `Business Rules`, and `Edge & Error Cases`.
- [ ] Every criterion contains one cohesive observable behaviour or one independently verifiable business rule.
- [ ] Grouped attributes form one result, use the same evidence, and share the same implementation status.
- [ ] Every criterion is a functional, observable, independently reviewable outcome that remains valid after a visual redesign.
- [ ] UI and UX requirements are kept outside feature acceptance criteria.
- [ ] Statuses, checkboxes, and the human-validation statement agree.
- [ ] Every owned story has a coverage-overview row and, when its proof boundary is defined, a per-criterion coverage table using a defined
      proof strategy; unresolved drafts name the decision that prevents a target, while reference-only stories have no invented criteria or
      proof.
- [ ] The coverage overview remains separate from product status and states the actual E2E integration boundary.
- [ ] Known gaps are visible and not hidden under `✅ Done`.
- [ ] Evidence links resolve to current code or tests.
- [ ] Related feature and contract documentation is linked without duplication.
- [ ] Shared architectural behaviour is linked to `docs/implementation/` rather than duplicated.
- [ ] Every diagram is purposeful and implemented in Mermaid.
- [ ] Root indexes contain links, not copied user stories.

## Validation

Run the repository Markdown checks after editing feature documentation or this guide:

```bash
npm run test:docs-freshness
npm run lint:docs-freshness
npm run lint:md
npm run format:md:check
bash scripts/audit-doc-drift.sh
git diff --check
```

The categorized acceptance-criteria contract is applied to every canonical product feature user story. Reference-only feature pages remain
exempt until they own user stories of their own.
