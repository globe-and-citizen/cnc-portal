# CNC Feature Evidence and Traceability

This guide specifies CNC-specific documentation, evidence, and test-traceability rules. Apply the shared feature methodology through the
[feature documentation entry point](./feature-specification-guide.md), and use the
[documentation maintenance policy](./documentation-maintenance.md) for repository-wide writing and diagram rules.

## CNC Documentation Layout

- Create canonical client module entry points at `docs/features/<kebab-case-module>/README.md` and backoffice module entry points at
  `docs/features/backoffice/<kebab-case-module>/README.md`. Keep the complete journey in the module README and link focused sibling
  documents only when details would obscure the journey.
- Keep the product model, status overview, and coverage overview at module level. Use a level-two feature heading and a level-three story
  heading for a direct feature; within a submodule use a level-two submodule, level-three feature, and level-four story heading. Nest
  criteria and coverage under each story. Add a submodule navigation table when submodules exist.
- Order status rows and detailed stories by ascending stable user-story ID, including within submodules. Keep a distinct lifecycle in the
  actual journey order. Preserve existing CNC identifiers and story links unless an authorized migration updates their known consumers.
- Start with module scope and `Last reviewed`; place the product model, lifecycle, status overview, coverage overview, features and stories,
  human validation, implementation evidence, and related documentation and known gaps in that order. Record a gap only when verified; omit
  the section when none is verified.
- Put the story's `As a`, `I want to`, and `So that` clauses on consecutive source and rendered lines. Tag system-side checks with a marker
  such as `_(API)_`, `_(contract)_`, or `_(system)_` when needed and describe the observable outcome.
- In product documentation call the user-facing workspace a **company**; use _team_ only alongside _company_ to identify a technical model,
  API, source identifier, or `/teams` route.

## Acceptance-Criterion Traceability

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

## Discovering Undocumented Behaviour from Tests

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

## Test Coverage Overview

Every canonical feature with owned acceptance criteria has a separate table immediately after the status overview. Do not add test state to
the product `Status` column: delivery, representative automated evidence, E2E scope, and the latest execution result are different facts.
Reference-only stories without owned criteria remain in the product status overview but do not receive invented criteria or coverage rows.
Keep draft stories visible in the coverage overview as `📝 Draft` with the missing product or proof-boundary decision; do not assign a
speculative proof target before the responsible implementation layer is decided.

When a story's coverage has not been assessed, record `Not assessed` as its coverage target and identify unknown evidence or decisions in
the overview. Do not invent a ratio or per-criterion proof assessment. Story progress and test coverage are separate: coverage may remain
unassessed even when a story has a known delivery status. Once coverage is assessed, record the applicable proof obligations and complete
the per-criterion table; `Not assessed` never means that a proof obligation is met or that a test is absent.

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

For every non-reference story whose coverage is assessed and proof boundary is defined, add a compact table after its acceptance criteria
and before its dependencies. Use one row per AC–strategy obligation, including repeated AC IDs when several strategies are required.
`Current Evidence` is the complete AC-level inventory on every row, while `Status` evaluates only the strategy on that row. An unresolved
draft may defer its per-criterion proof strategy until its product and implementation boundary are decided; identify that decision
explicitly in the overview and known gaps:

```markdown
## Test Coverage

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

## Implementation Evidence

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

## Validation

Run the documentation, freshness, and acceptance-traceability checks listed in
[CONTRIBUTION.md](../../CONTRIBUTION.md#agent-instructions-and-documentation-governance). For behavioral changes, also follow the
[documentation freshness policy](./documentation-freshness-policy.md).
