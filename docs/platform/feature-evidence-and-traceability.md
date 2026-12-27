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
  human validation, implementation evidence, and related documentation and known gaps in that order. Record a gap only when verified.
  Preserve unresolved decisions and questions even when no gap is confirmed; omit a section containing only confirmed gaps when it is empty.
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

Follow the shared guide's
[test-discovery process](https://github.com/W3-Frame/agent-skills/blob/develop/skills/w3-feature-documentation/references/evidence-and-traceability.md#using-tests-to-discover-undocumented-behavior).
The CNC-generated documentation-review queue includes behavior samples, feature-only tests, and technical-only tests to support that review.
Test titles are discovery hints, not proof of product intent or assertion quality.

## Test Coverage Overview

Follow the shared
[coverage overview contract](https://github.com/W3-Frame/agent-skills/blob/develop/skills/w3-feature-documentation/references/evidence-and-traceability.md#test-coverage-overview)
for its columns, journey labels, targets, gaps, and unassessed states. Refresh the overview when representative references or E2E boundaries
change. Keep the CNC evidence distribution, owning `E2E-PATH-*`, detailed test-file mapping, and execution artifacts in the generated
coverage report, CI, or a test-run record rather than duplicating them in the durable overview.

### Criterion assessments

Use the applications, allowed test types and composition order in the [shared proof-strategy registry](../testing/proof-strategies.md). Each
criterion may have multiple strategies, and every type in every assigned strategy is required. `UNIT` temporarily includes both focused and
local integration tests. Browser acceptance and integrated E2E are distinct; a test with a simulated required boundary does not prove that
real boundary. A dashboard E2E strategy may be planned even when no corresponding test has been identified.

After a story's acceptance criteria, use exactly these columns and one row per criterion and strategy:

```markdown
| Acceptance Criterion | Proof Strategy | Current Evidence | Status |
| :------------------- | :------------- | :--------------- | :----- |
| `AC-US-FEATURE-001-01` | `PS-FRONTEND-UNIT-E2E` | FRONTEND-UNIT-E2E + BACKEND-UNIT | ✅ Met |
| `AC-US-FEATURE-001-01` | `PS-BACKEND-UNIT` | FRONTEND-UNIT-E2E + BACKEND-UNIT | ✅ Met |
```

`Current Evidence` lists only evidence whose actual test assertions and boundaries have been examined and establish the criterion, grouped
as `APPLICATION-TYPE[-TYPE...] + APPLICATION-TYPE...`. Repeat the same verified evidence on every strategy row for that criterion. A test
marker identifies a candidate; it does not by itself establish evidence. Do not include unexamined or insufficient tests as verified proof.
Use `Not assessed` when no evidence has been assessed; `None verified` when tests were examined but no sufficient proof has yet been
established; and `None identified` only after a sufficiently scoped search and examination found no valid proof. None of these states proves
that an unsearched test does not exist. Locate candidate tests by their criterion ID or adjacent `Covers` declaration. Do not add test-type
labels to test titles.

`Status` assesses the strategy's required proof: use `✅ Met` only after its assertions and required real or mocked boundaries are examined
and established; `⚠️ Insufficient` for confirmed incomplete proof; `❌ Missing` only after a search establishes the absence of the required
proof; `🔎 Unverified` when assertions or boundaries remain unknown; and `📝 Pending` for an unresolved decision. A marker is not proof of
assertion quality, a passing run, or human acceptance. A listed application and test-type group is the reviewer’s declaration that its
actual assertions and required boundaries were verified. Record confirmed product or proof gaps in the existing Known Gaps section when
needed; do not add a proof-boundary table or rationale section.

A story's overview counts each criterion once, even when it has multiple strategies. Keep its coverage unassessed if any required obligation
remains unknown, and retain confirmed gaps. An E2E strategy names the application where the journey starts: a frontend E2E journey can
verify its real backend and contract boundaries; backend and contract E2E strategies represent journeys started directly at those
application boundaries.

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
