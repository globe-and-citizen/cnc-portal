import assert from 'node:assert/strict'
import test from 'node:test'
import {
  acceptanceCoverageLabels,
  classifyE2eCoverageMode,
  classifyTestCoverageLayer,
  countStaticTestDeclarations,
  extractStaticTestTitles,
  parseAcceptanceCoverageRows,
  parseAcceptanceCriteria,
  parseProofStrategies,
  singleIdCoverageComments,
  summarizeAcceptanceCriterionCoverage,
  summarizeTestFileInventory,
  validateAcceptanceCriteriaTraceability,
  validateFeatureCoverageStructure
} from './lib/acceptance-criteria-traceability.mjs'

const feature = (content, path = 'docs/features/example/README.md') => ({
  path,
  content
})
const testDocument = (content, path = 'app/src/example/__tests__/example.spec.ts') => ({
  path,
  content
})

const validFeature = feature(`# Example — User Stories

## US-EXAMPLE-001: Do Something

### Acceptance Criteria

#### Happy Path

- [x] \`AC-US-EXAMPLE-001-01\` The primary outcome succeeds.

#### Edge & Error Cases

- [ ] \`AC-US-EXAMPLE-001-02\` A failure preserves the previous state.
`)

test('parses acceptance criteria only inside a user story acceptance section', () => {
  assert.deepEqual(parseAcceptanceCriteria(validFeature), [
    {
      documentPath: validFeature.path,
      line: 9,
      storyId: 'US-EXAMPLE-001',
      checked: true,
      id: 'AC-US-EXAMPLE-001-01',
      outcome: 'The primary outcome succeeds.'
    },
    {
      documentPath: validFeature.path,
      line: 13,
      storyId: 'US-EXAMPLE-001',
      checked: false,
      id: 'AC-US-EXAMPLE-001-02',
      outcome: 'A failure preserves the previous state.'
    }
  ])
})

test('parses criteria and proof rows nested beneath the default user story', () => {
  const document = feature(`# Example

## US-EXAMPLE-001: Do Something

### US-EXAMPLE-001: Do Something

#### Acceptance Criteria

##### Happy Path

- [x] \`AC-US-EXAMPLE-001-01\` The result is persisted.

#### Test Coverage

| Acceptance Criterion | Proof Strategy | Current Evidence | Status |
| -------------------- | -------------- | ---------------- | ------ |
| \`AC-US-EXAMPLE-001-01\` | \`PS-API\` | Backend | ✅ Met |

#### Related Scenarios

- [ ] \`AC-US-EXAMPLE-001-02\` This is not an acceptance criterion.
`)
  assert.deepEqual(
    parseAcceptanceCriteria(document).map(({ id }) => id),
    ['AC-US-EXAMPLE-001-01']
  )
  assert.deepEqual(
    parseAcceptanceCoverageRows(document).map(({ id }) => id),
    ['AC-US-EXAMPLE-001-01']
  )
})

test('parses multiple stories beneath a distinct feature heading', () => {
  const document = feature(`# Example

## FEAT-EXAMPLE-001: Manage a task

### US-EXAMPLE-001-01: Create a task

#### Acceptance Criteria

##### Happy Path

- [x] \`AC-US-EXAMPLE-001-01-01\` The task is created.

### US-EXAMPLE-001-02: Update a task

#### Acceptance Criteria

##### Happy Path

- [ ] \`AC-US-EXAMPLE-001-02-01\` The task is updated.
`)
  assert.deepEqual(
    parseAcceptanceCriteria(document).map(({ id }) => id),
    ['AC-US-EXAMPLE-001-01-01', 'AC-US-EXAMPLE-001-02-01']
  )
})

test('parses submodule stories and closes each story at the next feature', () => {
  const document = feature(`# Accounts

## Status Overview

| User Story | Feature | Actor | Status | Intended Scope |
| --- | --- | --- | --- | --- |
| US-ACCOUNTS-BANK-001 | Fund Bank | Member | 🧪 Validation | Not assessed |
| US-ACCOUNTS-EXP-001 | Grant approval | Owner | 🧪 Validation | Not assessed |

## Test Coverage Overview

| User Story | Main Journey | Coverage Target | Gaps |
| --- | --- | --- | --- |
| US-ACCOUNTS-BANK-001 | ⬜ Planned | ❌ 0/1 met | AC-US-ACCOUNTS-BANK-001-01 |
| US-ACCOUNTS-EXP-001 | ⬜ Planned | ❌ 0/1 met | AC-US-ACCOUNTS-EXP-001-01 |

## Proof Strategy Reference

| Strategy | Proof Obligation | Required Evidence | Proof Rationale |
| --- | --- | --- | --- |
| \`PS-API\` | Backend rule | Backend | The API owns the result. |

## Submodule: Bank

### FEAT-ACCOUNTS-BANK-001: Fund Bank

#### US-ACCOUNTS-BANK-001: Fund Bank

##### Acceptance Criteria

###### Happy Path

- [x] \`AC-US-ACCOUNTS-BANK-001-01\` A deposit is credited.

##### Test Coverage

| Acceptance Criterion | Proof Strategy | Current Evidence | Status |
| --- | --- | --- | --- |
| \`AC-US-ACCOUNTS-BANK-001-01\` | \`PS-API\` | None linked | ❌ Missing |

### FEAT-ACCOUNTS-BANK-002: Feature without a story

##### Acceptance Criteria

- [x] \`AC-US-ACCOUNTS-BANK-001-02\` This is outside the preceding story.

##### Test Coverage

| \`AC-US-ACCOUNTS-BANK-001-02\` | \`PS-API\` | None linked | ❌ Missing |

## Submodule: Expense Account

### FEAT-ACCOUNTS-EXP-001: Grant Approval

#### US-ACCOUNTS-EXP-001: Grant Approval

##### Acceptance Criteria

###### Business Rules

- [x] \`AC-US-ACCOUNTS-EXP-001-01\` An approval is granted.

##### Test Coverage

| Acceptance Criterion | Proof Strategy | Current Evidence | Status |
| --- | --- | --- | --- |
| \`AC-US-ACCOUNTS-EXP-001-01\` | \`PS-API\` | None linked | ❌ Missing |
`)
  const expected = ['AC-US-ACCOUNTS-BANK-001-01', 'AC-US-ACCOUNTS-EXP-001-01']
  assert.deepEqual(
    parseAcceptanceCriteria(document).map(({ id }) => id),
    expected
  )
  assert.deepEqual(
    parseAcceptanceCoverageRows(document).map(({ id }) => id),
    expected
  )
  assert.deepEqual(validateFeatureCoverageStructure([document]), [])
})

test('requires the validated coverage structure for every assessable story', () => {
  const complete = feature(`# Example — User Stories

## Status Overview

| User Story | Title | Actor | Status |
| ---------- | ----- | ----- | ------ |
| US-EXAMPLE-001 | Do something | User | 🧪 Validation |
| US-EXAMPLE-002 | Future lookup | User | 📝 Draft |
| US-EXAMPLE-003 | Related result | User | 🔗 Reference |

## Test Coverage Overview

| User Story | Main Journey | Coverage Target | Gaps |
| ---------- | ------------ | --------------- | ---- |
| US-EXAMPLE-001 | ⬜ Planned | ❌ 0/1 met | AC-US-EXAMPLE-001-01 |
| US-EXAMPLE-002 | 📝 Draft | 📝 Not assessed | Lookup authority undecided |

## Proof Strategy Reference

| Strategy | Proof Obligation | Required Evidence | Proof Rationale |
| -------- | ---------------- | ----------------- | --------------- |
| \`PS-API\` | Backend rule | Backend | The API owns the persisted result. |

## US-EXAMPLE-001: Do Something

### Acceptance Criteria

#### Happy Path

- [x] \`AC-US-EXAMPLE-001-01\` The result is persisted.

### Test Coverage

| Acceptance Criterion | Proof Strategy | Current Evidence | Status |
| -------------------- | -------------- | ---------------- | ------ |
| \`AC-US-EXAMPLE-001-01\` | \`PS-API\` | None linked | ❌ Missing |

## US-EXAMPLE-002: Future Lookup

### Acceptance Criteria

#### Happy Path

- [ ] \`AC-US-EXAMPLE-002-01\` The lookup resolves the real status.

## US-EXAMPLE-003: Related Result

This is owned elsewhere.
`)

  assert.deepEqual(validateFeatureCoverageStructure([complete]), [])
  assert.deepEqual(
    validateFeatureCoverageStructure([
      feature(
        complete.content.replace(
          '| US-EXAMPLE-001 | Do something | User | 🧪 Validation |',
          '| [US-EXAMPLE-001](#us-example-001-do-something) | Do something | User | 🧪 Validation | Not assessed |'
        )
      )
    ]),
    []
  )
  assert.deepEqual(
    validateFeatureCoverageStructure([
      feature(complete.content.replace('## Test Coverage Overview', '## Old Coverage'))
    ]),
    ['docs/features/example/README.md is missing Test Coverage Overview.']
  )
  assert.deepEqual(
    validateFeatureCoverageStructure([
      feature(complete.content.replace('### Test Coverage', '### Old Coverage'))
    ]),
    ['docs/features/example/README.md is missing Test Coverage for US-EXAMPLE-001.']
  )
  assert.deepEqual(
    validateFeatureCoverageStructure([
      feature(complete.content.replace('❌ 0/1 met', '✅ 1/1 met'))
    ]),
    ['docs/features/example/README.md reports ✅ 1/1 met for US-EXAMPLE-001; expected 0/1.']
  )
  assert.deepEqual(
    validateFeatureCoverageStructure([
      feature(
        complete.content.replace(
          '## Proof Strategy Reference',
          '## Test Coverage Overview\n\n## Proof Strategy Reference'
        )
      )
    ]),
    ['docs/features/example/README.md repeats Test Coverage Overview; keep one canonical section.']
  )
})

test('reads status by header and preserves unassessed coverage without weakening assessed stories', () => {
  const document = feature(`# Example

## Status Overview

| User Story | Feature | Actor | Intended Scope | Status |
| --- | --- | --- | --- | --- |
| US-EXAMPLE-001 | Draft | User | Planned | 📝 Draft |
| US-EXAMPLE-002 | Related | User | Planned | 🔗 Reference |
| US-EXAMPLE-003 | Unknown | User | Planned | Not assessed |
| US-EXAMPLE-004 | In progress | User | Planned | 🚧 In Progress |

## Test Coverage Overview

| User Story | Main Journey | Coverage Target | Gaps |
| --- | --- | --- | --- |
| US-EXAMPLE-001 | 📝 Draft | 📝 Not assessed | Product decision pending |
| US-EXAMPLE-003 | Not assessed | 🔎 Not assessed | Not assessed |
| US-EXAMPLE-004 | Not assessed | Not assessed | Not assessed |

## US-EXAMPLE-001: Draft

### Acceptance Criteria

- [ ] \`AC-US-EXAMPLE-001-01\` A proposed result occurs.

## US-EXAMPLE-002: Related

This story is owned elsewhere.

## US-EXAMPLE-003: Unknown

### Acceptance Criteria

- [ ] \`AC-US-EXAMPLE-003-01\` An outcome occurs.

## US-EXAMPLE-004: In progress

### Acceptance Criteria

- [ ] \`AC-US-EXAMPLE-004-01\` A separate outcome occurs.
`)

  assert.deepEqual(validateFeatureCoverageStructure([document]), [])
  const assessed = feature(
    document.content.replace(
      '| US-EXAMPLE-004 | Not assessed | Not assessed | Not assessed |',
      '| US-EXAMPLE-004 | ⬜ Planned | ❌ 0/1 met | AC-US-EXAMPLE-004-01 |'
    )
  )
  assert.ok(
    validateFeatureCoverageStructure([assessed]).some((error) =>
      error.includes('missing Test Coverage for US-EXAMPLE-004')
    )
  )
  assert.ok(
    validateFeatureCoverageStructure([assessed]).some((error) =>
      error.includes('missing Proof Strategy Reference')
    )
  )

  const assessedDraft = feature(
    document.content.replace(
      '| US-EXAMPLE-001 | 📝 Draft | 📝 Not assessed | Product decision pending |',
      '| US-EXAMPLE-001 | ⬜ Planned | ❌ 0/1 met | AC-US-EXAMPLE-001-01 |'
    )
  )
  assert.ok(
    validateFeatureCoverageStructure([assessedDraft]).some((error) =>
      error.includes('missing Test Coverage for US-EXAMPLE-001')
    )
  )

  const falselyComplete = feature(
    document.content.replace(
      '| US-EXAMPLE-004 | Not assessed | Not assessed | Not assessed |',
      '| US-EXAMPLE-004 | Not assessed | Not assessed | — |'
    )
  )
  assert.ok(
    validateFeatureCoverageStructure([falselyComplete]).some((error) =>
      error.includes('cannot report no gaps for US-EXAMPLE-004')
    )
  )

  const missingStatus = feature(
    document.content.replace(
      '| US-EXAMPLE-004 | In progress | User | Planned | 🚧 In Progress |',
      '| US-EXAMPLE-004 | In progress | User | Planned |  |'
    )
  )
  assert.ok(
    validateFeatureCoverageStructure([missingStatus]).some((error) =>
      error.includes('missing a status for US-EXAMPLE-004')
    )
  )

  const missingStatusHeader = feature(
    document.content.replace('| Intended Scope | Status |', '| Intended Scope | Progress |')
  )
  assert.ok(
    validateFeatureCoverageStructure([missingStatusHeader]).some((error) =>
      error.includes('must have exactly one User Story and one Status column')
    )
  )
})

test('reads both overview tables by column names and keeps partially unassessed gaps explicit', () => {
  const document = feature(`# Example

## Status Overview

| Feature | Status | User Story | Actor | Intended Scope |
| --- | --- | --- | --- | --- |
| Planned | 🚧 In Progress | [US-EXAMPLE-001](#us-example-001-planned) | User | Planned |
| Related | 🔗 Reference | US-EXAMPLE-002 | User | Planned |

## Test Coverage Overview

| Gaps | Coverage Target | User Story | Main Journey |
| --- | --- | --- | --- |
| AC-US-EXAMPLE-001-01 needs review; other gaps not assessed | 🔎 Not assessed | \`US-EXAMPLE-001\` | Not assessed |

## US-EXAMPLE-001: Planned

### Acceptance Criteria

- [ ] \`AC-US-EXAMPLE-001-01\` An outcome occurs.

## US-EXAMPLE-002: Related

This story is owned elsewhere.
`)
  assert.deepEqual(validateFeatureCoverageStructure([document]), [])
})

test('rejects a single-ID Covers block in favor of the representative test title', () => {
  const result = validateAcceptanceCriteriaTraceability({
    featureDocuments: [validFeature],
    testDocuments: [
      testDocument(`describe('[US-EXAMPLE-001] Example', () => {
  /**
   * Covers:
   * - [AC-US-EXAMPLE-001-01]
   */
  it('proves the primary outcome', () => {})
})`)
    ]
  })

  assert.deepEqual(result.errors, [
    'app/src/example/__tests__/example.spec.ts:2 uses a Covers block for only AC-US-EXAMPLE-001-01; put the ID in the representative test or suite title instead.'
  ])
  assert.equal(result.criteria.length, 2)
  assert.equal(result.references.length, 1)
})

test('accepts a single acceptance ID in the representative test title', () => {
  const document = testDocument(`describe('[US-EXAMPLE-001] Example', () => {
  it('[AC-US-EXAMPLE-001-01] proves the primary outcome', () => {})
})`)
  const result = validateAcceptanceCriteriaTraceability({
    featureDocuments: [validFeature],
    testDocuments: [document]
  })

  assert.deepEqual(singleIdCoverageComments(document), [])
  assert.deepEqual(result.errors, [])
  assert.equal(result.references.length, 1)
})

test('accepts a Covers block containing multiple canonical IDs', () => {
  const featureWithTwoImplementedCriteria = feature(
    validFeature.content.replace('- [ ] `AC-US-EXAMPLE-001-02`', '- [x] `AC-US-EXAMPLE-001-02`')
  )
  const result = validateAcceptanceCriteriaTraceability({
    featureDocuments: [featureWithTwoImplementedCriteria],
    testDocuments: [
      testDocument(`describe('[US-EXAMPLE-001] Example', () => {
  /**
   * Covers:
   * - [AC-US-EXAMPLE-001-01]
   * - [AC-US-EXAMPLE-001-02]
   */
  it('proves the complete outcome', () => {})
})`)
    ]
  })

  assert.deepEqual(result.errors, [])
  assert.equal(result.references.length, 2)
})

test('validates optional per-story coverage targets against representative evidence', () => {
  const documentedCoverage = feature(`${validFeature.content.replace(
    '## US-EXAMPLE-001: Do Something',
    `## Proof Strategy Reference

| Strategy | Proof Obligation | Required Evidence | Proof Rationale |
| -------- | ---------------- | ----------------- | --------------- |
| \`PS-API\` | Real API boundary | Integrated E2E | The API boundary must work. |
| \`PS-BROWSER\` | Browser behavior | Mocked browser | The browser branch needs a controlled response. |

## US-EXAMPLE-001: Do Something`
  )}

### Test Coverage

| Acceptance Criterion | Proof Strategy | Current Evidence | Status |
| -------------------- | -------------- | ---------------- | ------ |
| \`AC-US-EXAMPLE-001-01\` | \`PS-API\` | Integrated E2E | ✅ Met |
| \`AC-US-EXAMPLE-001-02\` | \`PS-BROWSER\` | None linked | ❌ Missing |
`)
  const integratedTest = testDocument(
    `test.describe('[US-EXAMPLE-001] journey', { tag: '@integrated' }, () => {
  test('[AC-US-EXAMPLE-001-01] proves the primary outcome', () => {})
})`,
    'app/test/e2e/example.integrated.spec.ts'
  )

  assert.equal(parseAcceptanceCoverageRows(documentedCoverage).length, 2)
  assert.deepEqual(parseProofStrategies(documentedCoverage), [
    {
      documentPath: 'docs/features/example/README.md',
      line: 7,
      id: 'PS-API',
      obligation: 'Real API boundary',
      expected: 'Integrated E2E',
      rationale: 'The API boundary must work.'
    },
    {
      documentPath: 'docs/features/example/README.md',
      line: 8,
      id: 'PS-BROWSER',
      obligation: 'Browser behavior',
      expected: 'Mocked browser',
      rationale: 'The browser branch needs a controlled response.'
    }
  ])
  assert.deepEqual(parseAcceptanceCoverageRows(documentedCoverage)[0], {
    documentPath: 'docs/features/example/README.md',
    line: 27,
    storyId: 'US-EXAMPLE-001',
    id: 'AC-US-EXAMPLE-001-01',
    strategyId: 'PS-API',
    responsibilities: null,
    expected: null,
    rationale: null,
    current: 'Integrated E2E',
    status: '✅ Met'
  })
  assert.deepEqual(
    validateAcceptanceCriteriaTraceability({
      featureDocuments: [documentedCoverage],
      testDocuments: [integratedTest]
    }).errors,
    []
  )
  assert.deepEqual(
    validateAcceptanceCriteriaTraceability({
      featureDocuments: [
        feature(
          documentedCoverage.content.replace(
            'Integrated E2E | ✅ Met',
            'Integrated E2E | ⚠️ Insufficient'
          )
        )
      ],
      testDocuments: [integratedTest]
    }).errors,
    []
  )
  assert.deepEqual(
    validateAcceptanceCriteriaTraceability({
      featureDocuments: [
        feature(
          documentedCoverage.content.replace(
            'Integrated E2E | ✅ Met',
            'Integrated E2E | 🔎 Unverified'
          )
        )
      ],
      testDocuments: [integratedTest]
    }).errors,
    []
  )
})

test('rejects invalid proof strategies and unknown strategy references', () => {
  const documentedCoverage = feature(`${validFeature.content.replace(
    '## US-EXAMPLE-001: Do Something',
    `## Proof Strategy Reference

| Strategy | Proof Obligation | Required Evidence | Proof Rationale |
| -------- | ---------------- | ----------------- | --------------- |
| \`PS-API\` | Database rule | Integrated E2E | |
| \`PS-BROWSER\` | Browser behavior | Browser snapshot | The browser branch needs controlled data. |

## US-EXAMPLE-001: Do Something`
  )}

### Test Coverage

| Acceptance Criterion | Proof Strategy | Current Evidence | Status |
| -------------------- | -------------- | ---------------- | ------ |
| \`AC-US-EXAMPLE-001-01\` | \`PS-API\` | Integrated E2E | ✅ Met |
| \`AC-US-EXAMPLE-001-02\` | \`PS-UNKNOWN\` | None linked | ❌ Missing |
`)
  const integratedTest = testDocument(
    `test.describe('[US-EXAMPLE-001] journey', { tag: '@integrated' }, () => {
  test('[AC-US-EXAMPLE-001-01] proves the primary outcome', () => {})
})`,
    'app/test/e2e/example.integrated.spec.ts'
  )

  assert.deepEqual(
    validateAcceptanceCriteriaTraceability({
      featureDocuments: [documentedCoverage],
      testDocuments: [integratedTest]
    }).errors,
    [
      'docs/features/example/README.md:7 uses unsupported proof obligation Database rule for PS-API.',
      'docs/features/example/README.md:7 is missing a proof rationale for PS-API.',
      'docs/features/example/README.md:8 requires Browser snapshot for PS-BROWSER; Browser behavior requires Mocked browser.',
      'docs/features/example/README.md:8 uses unsupported required evidence Browser snapshot for PS-BROWSER.',
      'docs/features/example/README.md:28 references unknown proof strategy PS-UNKNOWN for AC-US-EXAMPLE-001-02.'
    ]
  )
})

test('rejects stale current coverage and derived status cells', () => {
  const documentedCoverage = feature(`${validFeature.content}

### Test Coverage

| Acceptance Criterion | Expected Coverage | Current Coverage | Status |
| -------------------- | ----------------- | ---------------- | ------ |
| \`AC-US-EXAMPLE-001-01\` | Integrated E2E | Mocked browser | ✅ Met |
| \`AC-US-EXAMPLE-001-02\` | Backend | None linked | ✅ Met |
`)
  const integratedTest = testDocument(
    `test.describe('[US-EXAMPLE-001] journey', { tag: '@integrated' }, () => {
  test('[AC-US-EXAMPLE-001-01] proves the primary outcome', () => {})
})`,
    'app/test/e2e/example.integrated.spec.ts'
  )

  assert.deepEqual(
    validateAcceptanceCriteriaTraceability({
      featureDocuments: [documentedCoverage],
      testDocuments: [integratedTest]
    }).errors,
    [
      'docs/features/example/README.md:20 reports Mocked browser for AC-US-EXAMPLE-001-01; current representative coverage is Integrated E2E.',
      'docs/features/example/README.md:21 reports ✅ Met for AC-US-EXAMPLE-001-02; expected ❌ Missing.'
    ]
  )
})

test('allows an unresolved proof decision only for an unchecked criterion', () => {
  const pending = feature(`${validFeature.content}

### Test Coverage

| Acceptance Criterion | Proof Strategy | Current Evidence | Status |
| -------------------- | -------------- | ---------------- | ------ |
| \`AC-US-EXAMPLE-001-01\` | Frontend | None linked | ❌ Missing |
| \`AC-US-EXAMPLE-001-02\` | Decision pending | None linked | 📝 Pending |
`)

  assert.deepEqual(
    validateAcceptanceCriteriaTraceability({
      featureDocuments: [pending],
      testDocuments: []
    }).errors,
    []
  )
  assert.deepEqual(
    validateAcceptanceCriteriaTraceability({
      featureDocuments: [
        feature(
          pending.content.replace('- [ ] `AC-US-EXAMPLE-001-02`', '- [x] `AC-US-EXAMPLE-001-02`')
        )
      ],
      testDocuments: []
    }).errors,
    [
      'docs/features/example/README.md:21 may defer a proof decision only for an unchecked criterion without linked evidence.'
    ]
  )
})

const sharedProofStrategies = feature(
  `## Proof Strategy Reference

| Strategy | Proof Obligation | Required Evidence | Proof Rationale |
| -------- | ---------------- | ----------------- | --------------- |
| \`PS-FRONTEND\` | Frontend rule | Frontend | The client owns this rule. |
| \`PS-BACKEND\` | Backend rule | Backend | The API owns this rule. |
| \`PS-API-INTEGRATED\` | Real API boundary | Integrated E2E | The hand-off must work. |
`,
  'docs/testing/proof-strategies.md'
)

const composableFeature = feature(`# Example — User Stories

## Status Overview

| User Story | Title | Actor | Status |
| ---------- | ----- | ----- | ------ |
| US-EXAMPLE-001 | Complete a transaction | User | 🧪 Validation |

## Test Coverage Overview

| User Story | Main Journey | Coverage Target | Gaps |
| ---------- | ------------ | --------------- | ---- |
| US-EXAMPLE-001 | ⬜ Planned | ⚠️ 1/2 met | AC-US-EXAMPLE-001-02 |

Proof obligations use the [shared proof-strategy registry](../../testing/proof-strategies.md).

## US-EXAMPLE-001: Complete a Transaction

### Acceptance Criteria

#### Happy Path

- [x] \`AC-US-EXAMPLE-001-01\` Client and API rules hold.
- [x] \`AC-US-EXAMPLE-001-02\` The browser/API hand-off persists the result.

### Test Coverage

| Acceptance Criterion | Proof Strategy | Current Evidence | Status |
| -------------------- | -------------- | ---------------- | ------ |
| \`AC-US-EXAMPLE-001-01\` | \`PS-FRONTEND\` | Frontend + Backend | ✅ Met |
| \`AC-US-EXAMPLE-001-01\` | \`PS-BACKEND\` | Frontend + Backend | ✅ Met |
| \`AC-US-EXAMPLE-001-02\` | \`PS-BACKEND\` | Frontend + Backend | ✅ Met |
| \`AC-US-EXAMPLE-001-02\` | \`PS-API-INTEGRATED\` | Frontend + Backend | ⚠️ Insufficient |
`)

const composableTests = [
  testDocument('test("[AC-US-EXAMPLE-001-01] [AC-US-EXAMPLE-001-02] client", () => {})'),
  testDocument(
    'test("[AC-US-EXAMPLE-001-01] [AC-US-EXAMPLE-001-02] API", () => {})',
    'backend/src/example/example.test.ts'
  )
]

test('requires an unassessed overview when required assertions have not been reviewed', () => {
  const unreviewed = feature(
    composableFeature.content
      .replace(
        '| `AC-US-EXAMPLE-001-01` | `PS-BACKEND` | Frontend + Backend | ✅ Met |',
        '| `AC-US-EXAMPLE-001-01` | `PS-BACKEND` | Frontend + Backend | 🔎 Unverified |'
      )
      .replace('⚠️ 1/2 met', '❌ 0/2 met')
  )
  assert.ok(
    validateFeatureCoverageStructure([unreviewed], sharedProofStrategies).some((error) =>
      error.includes(
        'must report Not assessed for US-EXAMPLE-001 while required assertions are unverified'
      )
    )
  )

  const correctlyUnassessed = feature(
    unreviewed.content.replace(
      '| US-EXAMPLE-001 | ⬜ Planned | ❌ 0/2 met | AC-US-EXAMPLE-001-02 |',
      '| US-EXAMPLE-001 | ⬜ Planned | 🔎 Not assessed | AC-US-EXAMPLE-001-02 is insufficient; other assertions not assessed |'
    )
  )
  assert.deepEqual(
    validateAcceptanceCriteriaTraceability({
      featureDocuments: [correctlyUnassessed],
      proofStrategyDocument: sharedProofStrategies,
      testDocuments: composableTests,
      enforceFeatureCoverage: true
    }).errors,
    []
  )
})

test('composes independent obligations without inferring integrated proof from unit layers', () => {
  const validate = (document, tests = composableTests) =>
    validateAcceptanceCriteriaTraceability({
      featureDocuments: [document],
      proofStrategyDocument: sharedProofStrategies,
      testDocuments: tests,
      enforceFeatureCoverage: true
    }).errors

  assert.deepEqual(validate(composableFeature), [])
  assert.ok(
    validate(
      feature(
        composableFeature.content.replace(
          '`PS-API-INTEGRATED` | Frontend + Backend | ⚠️ Insufficient',
          '`PS-API-INTEGRATED` | Frontend + Backend | ✅ Met'
        )
      )
    ).some((error) => error.includes('expected ⚠️ Insufficient'))
  )
  assert.ok(
    validate(feature(composableFeature.content.replace('⚠️ 1/2 met', '✅ 2/2 met'))).some((error) =>
      error.includes('expected 1/2')
    )
  )
  assert.ok(
    validate(
      feature(
        composableFeature.content.replace(
          '| `AC-US-EXAMPLE-001-01` | `PS-BACKEND` | Frontend + Backend | ✅ Met |',
          '| `AC-US-EXAMPLE-001-01` | `PS-BACKEND` | Frontend | ✅ Met |'
        )
      )
    ).some((error) => error.includes('current representative coverage is Frontend + Backend'))
  )

  const integrated = testDocument(
    'test.describe("journey", { tag: "@integrated" }, () => { test("[AC-US-EXAMPLE-001-02] persists", () => {}) })',
    'app/test/e2e/example.integrated.spec.ts'
  )
  const completed = feature(
    composableFeature.content
      .replace('⚠️ 1/2 met', '✅ 2/2 met')
      .replace(
        '| `AC-US-EXAMPLE-001-02` | `PS-BACKEND` | Frontend + Backend | ✅ Met |',
        '| `AC-US-EXAMPLE-001-02` | `PS-BACKEND` | Integrated E2E + Frontend + Backend | ✅ Met |'
      )
      .replace(
        '| `AC-US-EXAMPLE-001-02` | `PS-API-INTEGRATED` | Frontend + Backend | ⚠️ Insufficient |',
        '| `AC-US-EXAMPLE-001-02` | `PS-API-INTEGRATED` | Integrated E2E + Frontend + Backend | ✅ Met |'
      )
  )
  assert.deepEqual(validate(completed, [...composableTests, integrated]), [])
})

test('a real chain journey does not replace its independently required contract proof', () => {
  const registry = feature(
    `## Proof Strategy Reference

| Strategy | Proof Obligation | Required Evidence | Proof Rationale |
| -------- | ---------------- | ----------------- | --------------- |
| \`PS-CONTRACT\` | Contract rule | Contract | The contract owns the state transition. |
| \`PS-CHAIN-INTEGRATED\` | Real chain boundary | Integrated E2E | The portal must cross the real chain boundary. |
`,
    'docs/testing/proof-strategies.md'
  )
  const documented = feature(`# Example — User Stories

## Status Overview

| User Story | Title | Actor | Status |
| ---------- | ----- | ----- | ------ |
| US-EXAMPLE-001 | Transfer a balance | User | 🧪 Validation |

## Test Coverage Overview

| User Story | Main Journey | Coverage Target | Gaps |
| ---------- | ------------ | --------------- | ---- |
| US-EXAMPLE-001 | ✅ Integrated | ⚠️ 0/1 | AC-US-EXAMPLE-001-01 |

Proof obligations use the [shared registry](../../testing/proof-strategies.md).

## US-EXAMPLE-001: Transfer a Balance

### Acceptance Criteria

#### Happy Path

- [x] \`AC-US-EXAMPLE-001-01\` A successful transfer updates the contract balance.

### Test Coverage

| Acceptance Criterion | Proof Strategy | Current Evidence | Status |
| -------------------- | -------------- | ---------------- | ------ |
| \`AC-US-EXAMPLE-001-01\` | \`PS-CHAIN-INTEGRATED\` | Integrated E2E | ✅ Met |
| \`AC-US-EXAMPLE-001-01\` | \`PS-CONTRACT\` | Integrated E2E | ⚠️ Insufficient |
`)
  const integrated = testDocument(
    'test.describe("journey", { tag: "@integrated" }, () => { test("[AC-US-EXAMPLE-001-01] transfers", () => {}) })',
    'app/test/e2e/example.integrated.spec.ts'
  )
  const validate = (document, tests) =>
    validateAcceptanceCriteriaTraceability({
      featureDocuments: [document],
      proofStrategyDocument: registry,
      testDocuments: tests,
      enforceFeatureCoverage: true
    }).errors

  assert.deepEqual(validate(documented, [integrated]), [])
  const contract = testDocument(
    'it("[AC-US-EXAMPLE-001-01] updates the balance", () => {})',
    'contract/test/Example.spec.ts'
  )
  const complete = feature(
    documented.content
      .replace('⚠️ 0/1 | AC-US-EXAMPLE-001-01', '✅ 1/1 | —')
      .replaceAll('Integrated E2E | ✅ Met', 'Integrated E2E + Contract | ✅ Met')
      .replace('Integrated E2E | ⚠️ Insufficient', 'Integrated E2E + Contract | ✅ Met')
  )
  assert.deepEqual(validate(complete, [integrated, contract]), [])
})

test('a focused strategy cannot redefine its required test layer as integrated E2E', () => {
  const invalidRegistry = feature(
    sharedProofStrategies.content.replace(
      '\`PS-BACKEND\` | Backend rule | Backend |',
      '\`PS-BACKEND\` | Backend rule | Integrated E2E |'
    ),
    sharedProofStrategies.path
  )
  const errors = validateAcceptanceCriteriaTraceability({
    featureDocuments: [composableFeature],
    proofStrategyDocument: invalidRegistry,
    testDocuments: composableTests,
    enforceFeatureCoverage: true
  }).errors

  assert.ok(errors.some((error) => error.includes('Backend rule requires Backend')))
})

test('rejects duplicate, missing, local, and undefined shared strategy assignments', () => {
  const validate = (document, registry = sharedProofStrategies) =>
    validateAcceptanceCriteriaTraceability({
      featureDocuments: [document],
      proofStrategyDocument: registry,
      testDocuments: composableTests,
      enforceFeatureCoverage: true
    }).errors

  assert.ok(
    validate(
      feature(
        composableFeature.content.replace(
          '| `AC-US-EXAMPLE-001-01` | `PS-BACKEND` | Frontend + Backend | ✅ Met |',
          '| `AC-US-EXAMPLE-001-01` | `PS-BACKEND` | Frontend + Backend | ✅ Met |\n| `AC-US-EXAMPLE-001-01` | `PS-BACKEND` | Frontend + Backend | ✅ Met |'
        )
      )
    ).some((error) => error.includes('duplicates proof strategy PS-BACKEND'))
  )
  assert.ok(
    validate(
      feature(
        composableFeature.content.replace(
          '| `AC-US-EXAMPLE-001-02` | `PS-BACKEND` | Frontend + Backend | ✅ Met |\n| `AC-US-EXAMPLE-001-02` | `PS-API-INTEGRATED` | Frontend + Backend | ⚠️ Insufficient |',
          ''
        )
      )
    ).some((error) => error.includes('missing a test-coverage row for AC-US-EXAMPLE-001-02'))
  )
  assert.ok(
    validate(
      feature(composableFeature.content.replace('`PS-API-INTEGRATED`', '`PS-UNKNOWN`'))
    ).some((error) => error.includes('unknown proof strategy PS-UNKNOWN'))
  )
  assert.ok(
    validate(
      feature(
        `${composableFeature.content}\n## Proof Strategy Reference\n\n| Strategy | Proof Obligation | Required Evidence | Proof Rationale |\n| -------- | ---------------- | ----------------- | --------------- |\n| \`PS-BACKEND\` | Backend rule | Backend | Local override. |`
      )
    ).some((error) => error.includes('redefines proof strategies'))
  )
  assert.ok(
    validate(
      feature(
        `${composableFeature.content}\n## Local definitions\n\n| \`PS-BACKEND\` | Backend rule | Backend | Local override. |`
      )
    ).some((error) => error.includes('contains a local proof-strategy definition'))
  )
  assert.ok(
    validate(
      composableFeature,
      feature(
        `${sharedProofStrategies.content}| \`PS-BACKEND\` | Backend rule | Backend | Conflicting duplicate. |`,
        sharedProofStrategies.path
      )
    ).some((error) => error.includes('duplicates proof strategy PS-BACKEND'))
  )
})

test('classifies representative evidence by repository layer', () => {
  assert.equal(classifyTestCoverageLayer('app/src/example/__tests__/example.spec.ts'), 'frontend')
  assert.equal(
    classifyTestCoverageLayer('backend/src/example/__tests__/example.test.ts'),
    'backend'
  )
  assert.equal(classifyTestCoverageLayer('contract/test/Example.spec.ts'), 'contract')
  assert.equal(
    classifyTestCoverageLayer('contract/scripts/__tests__/deployment.node.mjs'),
    'contract'
  )
  assert.equal(classifyTestCoverageLayer('dashboard/app/example.test.ts'), 'dashboard')
  assert.equal(classifyTestCoverageLayer('app/test/e2e/example.spec.ts'), 'e2e')
  assert.equal(classifyTestCoverageLayer('scripts/example.test.mjs'), 'other')
})

test('classifies E2E evidence by its declared integration mode', () => {
  assert.equal(
    classifyE2eCoverageMode(
      testDocument(
        "test.describe('journey', { tag: '@integrated' }, () => {})",
        'app/test/e2e/integrated.spec.ts'
      )
    ),
    'integrated'
  )
  assert.equal(
    classifyE2eCoverageMode(
      testDocument(
        "test.describe('variant', { tag: '@mocked' }, () => {})",
        'app/test/e2e/mocked.spec.ts'
      )
    ),
    'mocked'
  )
  assert.equal(
    classifyE2eCoverageMode(
      testDocument("test('ambiguous', () => {})", 'app/test/e2e/ambiguous.spec.ts')
    ),
    'unclassified'
  )
  assert.equal(classifyE2eCoverageMode(testDocument("test('unit', () => {})")), null)
})

test('summarizes unique representative files for every acceptance criterion', () => {
  const criteria = parseAcceptanceCriteria(validFeature)
  const coverage = summarizeAcceptanceCriterionCoverage(criteria, [
    {
      id: 'AC-US-EXAMPLE-001-01',
      documentPath: 'app/src/example/__tests__/example.spec.ts'
    },
    {
      id: 'AC-US-EXAMPLE-001-01',
      documentPath: 'app/src/example/__tests__/example.spec.ts'
    },
    {
      id: 'AC-US-EXAMPLE-001-01',
      documentPath: 'app/test/e2e/example.spec.ts',
      e2eMode: 'integrated'
    }
  ])

  assert.deepEqual(coverage[0].layers, {
    frontend: ['app/src/example/__tests__/example.spec.ts'],
    backend: [],
    contract: [],
    dashboard: [],
    e2e: ['app/test/e2e/example.spec.ts'],
    other: []
  })
  assert.deepEqual(coverage[0].e2eModes, {
    integrated: ['app/test/e2e/example.spec.ts'],
    mocked: [],
    unclassified: []
  })
  assert.deepEqual(coverage[1].layers, {
    frontend: [],
    backend: [],
    contract: [],
    dashboard: [],
    e2e: [],
    other: []
  })
  assert.deepEqual(coverage[1].e2eModes, {
    integrated: [],
    mocked: [],
    unclassified: []
  })
})

test('inventories every test file and maps explicit IDs plus canonical feature evidence', () => {
  const criteria = parseAcceptanceCriteria(validFeature)
  const inventory = summarizeTestFileInventory(
    criteria,
    [
      testDocument(`describe('[US-EXAMPLE-001] Example', () => {
  it('[AC-US-EXAMPLE-001-01] proves the primary outcome', () => {})
})`),
      testDocument("test('covers a technical helper', () => {})", 'contract/test/Helper.spec.ts'),
      testDocument(
        "test('supports the feature', () => {})",
        'app/src/example/__tests__/linked.spec.ts'
      ),
      testDocument('export const fixture = true', 'app/src/example/__tests__/fixture.ts')
    ],
    [
      feature(
        `- [Feature tests](../../../app/src/example/__tests__/linked.spec.ts)`,
        validFeature.path
      )
    ],
    [
      feature(
        `- [Contract helper tests](../../../../contract/test/Helper.spec.ts)`,
        'docs/contracts/features/example/README.md'
      )
    ]
  )

  assert.equal(
    countStaticTestDeclarations({
      content: "it('one', () => {}); test.each([])('two', () => {})"
    }),
    2
  )
  assert.deepEqual(inventory, [
    {
      path: 'app/src/example/__tests__/example.spec.ts',
      layer: 'frontend',
      e2eMode: null,
      declarations: 1,
      titles: ['[AC-US-EXAMPLE-001-01] proves the primary outcome'],
      acceptanceIds: ['AC-US-EXAMPLE-001-01'],
      storyIds: ['US-EXAMPLE-001'],
      featureDocuments: ['docs/features/example/README.md'],
      technicalDocuments: [],
      mappingSources: ['US/AC marker']
    },
    {
      path: 'contract/test/Helper.spec.ts',
      layer: 'contract',
      e2eMode: null,
      declarations: 1,
      titles: ['covers a technical helper'],
      acceptanceIds: [],
      storyIds: [],
      featureDocuments: [],
      technicalDocuments: ['docs/contracts/features/example/README.md'],
      mappingSources: ['technical evidence']
    },
    {
      path: 'app/src/example/__tests__/linked.spec.ts',
      layer: 'frontend',
      e2eMode: null,
      declarations: 1,
      titles: ['supports the feature'],
      acceptanceIds: [],
      storyIds: [],
      featureDocuments: ['docs/features/example/README.md'],
      technicalDocuments: [],
      mappingSources: ['canonical evidence']
    }
  ])
})

test('extracts direct and parameterized static test titles', () => {
  assert.deepEqual(
    extractStaticTestTitles(
      testDocument(`it('direct outcome', () => {})
test.skip('skipped outcome', () => {})
test.each([{ value: 1 }])('parameterized outcome: $value', () => {})
test.each\`
  value
  ${'${1}'}
\`('table outcome: $value', () => {})`)
    ),
    ['direct outcome', 'skipped outcome', 'parameterized outcome: $value', 'table outcome: $value']
  )
})

test('rejects a criterion without an ID', () => {
  const result = validateAcceptanceCriteriaTraceability({
    featureDocuments: [
      feature(`## US-EXAMPLE-001: Do Something

### Acceptance Criteria

- [x] The primary outcome succeeds.
`)
    ],
    testDocuments: []
  })

  assert.deepEqual(result.errors, [
    'docs/features/example/README.md:5 is missing an acceptance-criterion ID for US-EXAMPLE-001.'
  ])
})

test('rejects an ID owned by another story', () => {
  const result = validateAcceptanceCriteriaTraceability({
    featureDocuments: [
      feature(`## US-EXAMPLE-001: Do Something

### Acceptance Criteria

- [x] \`AC-US-EXAMPLE-002-01\` The primary outcome succeeds.
`)
    ],
    testDocuments: []
  })

  assert.deepEqual(result.errors, [
    'docs/features/example/README.md:5 uses AC-US-EXAMPLE-002-01, which does not belong to US-EXAMPLE-001.'
  ])
})

test('preserves retired criterion numbers while rejecting duplicate and invalid sequences', () => {
  const result = validateAcceptanceCriteriaTraceability({
    featureDocuments: [
      feature(`## US-EXAMPLE-001: Do Something

### Acceptance Criteria

- [x] \`AC-US-EXAMPLE-001-02\` The primary outcome succeeds.
- [x] \`AC-US-EXAMPLE-001-02\` The secondary outcome succeeds.
- [ ] \`AC-US-EXAMPLE-001-04\` A later outcome succeeds.
- [ ] \`AC-US-EXAMPLE-001-00\` An invalid zero sequence.
- [ ] \`AC-US-EXAMPLE-001-001\` An invalid padded sequence.
`)
    ],
    testDocuments: []
  })

  assert.deepEqual(result.errors, [
    'docs/features/example/README.md:6 duplicates AC-US-EXAMPLE-001-02, already used at docs/features/example/README.md:5.',
    'US-EXAMPLE-001 must use positive acceptance-criterion sequence numbers with at least two digits and no redundant leading zeros; invalid: 00, 001.'
  ])

  const afterRetirement = feature(`## US-EXAMPLE-001: Do Something

### Acceptance Criteria

- [x] \`AC-US-EXAMPLE-001-01\` The first result remains.
- [ ] \`AC-US-EXAMPLE-001-03\` The later result remains after 02 was retired.
`)
  assert.deepEqual(
    validateAcceptanceCriteriaTraceability({
      featureDocuments: [afterRetirement],
      testDocuments: []
    }).errors,
    []
  )
})

test('rejects a test reference to an unknown criterion', () => {
  const result = validateAcceptanceCriteriaTraceability({
    featureDocuments: [validFeature],
    testDocuments: [
      testDocument("it('[AC-US-EXAMPLE-001-03] proves an unknown outcome', () => {})")
    ]
  })

  assert.deepEqual(result.errors, [
    'app/src/example/__tests__/example.spec.ts references unknown acceptance criterion AC-US-EXAMPLE-001-03.'
  ])
})

test('rejects a test reference to an unchecked criterion', () => {
  const result = validateAcceptanceCriteriaTraceability({
    featureDocuments: [validFeature],
    testDocuments: [
      testDocument("it('[AC-US-EXAMPLE-001-02] claims an unfinished outcome', () => {})")
    ]
  })

  assert.deepEqual(result.errors, [
    'app/src/example/__tests__/example.spec.ts references unchecked acceptance criterion AC-US-EXAMPLE-001-02 at docs/features/example/README.md:13.'
  ])
})

test('identifies missing sections, mismatched story order and an invalid overview header', () => {
  const status =
    '## Status Overview\n| User Story | Feature | Actor | Status |\n| US-EXAMPLE-001 | Example | User | Ready |'
  const overview =
    '## Test Coverage Overview\n| User Story | Main Journey | Coverage Target | Gaps |\n| US-EXAMPLE-001 | Flow | 0/2 | Missing |'
  const story = validFeature.content
  for (const [document, message] of [
    [overview + '\n' + story, /missing Status Overview/],
    [status + '\n' + story, /missing Test Coverage Overview/],
    [
      [status, overview.replace('Main Journey', 'Journey'), story].join('\n'),
      /must use User Story, Main Journey/
    ],
    [
      [status, overview, story.replace('## US-EXAMPLE-001:', '## US-EXAMPLE-002:')].join('\n'),
      /every detailed story once/
    ],
    [
      [status, overview.replace('US-EXAMPLE-001', 'US-EXAMPLE-002'), story].join('\n'),
      /every owned story once/
    ],
    [[status, overview, story].join('\n'), /missing Proof Strategy Reference/]
  ]) {
    assert.ok(
      validateFeatureCoverageStructure([feature(document)]).some((error) => message.test(error))
    )
  }
  const unlinked = feature([status, overview, story].join('\n'))
  assert.ok(
    validateFeatureCoverageStructure([unlinked], sharedProofStrategies).some((error) =>
      error.includes('must link to the shared proof-strategy registry')
    )
  )
  const missingRegistry = validateAcceptanceCriteriaTraceability({
    featureDocuments: [],
    testDocuments: [],
    enforceFeatureCoverage: true
  })
  assert.deepEqual(missingRegistry.errors, [
    'Strict feature coverage requires the shared proof-strategy registry.'
  ])
})

test('reports unsupported proof assignments, misplaced criteria and empty shared registries', () => {
  const first = 'AC-US-EXAMPLE-001-01'
  const rows = (story, coverage) => feature(story + '\n\n### Test Coverage\n' + coverage)
  const validate = (document, proofStrategyDocument = null) =>
    validateAcceptanceCriteriaTraceability({
      featureDocuments: [document],
      proofStrategyDocument,
      testDocuments: []
    }).errors
  const individual = rows(
    validFeature.content,
    '| ' + first + ' | Frontend | None linked | ❌ Missing |'
  )
  assert.ok(
    validate(individual, sharedProofStrategies).some((error) =>
      error.includes('must reference a shared proof strategy')
    )
  )
  assert.ok(
    validate(individual, feature('## Proof Strategy Reference')).some((error) =>
      error.includes('has no proof-strategy definitions')
    )
  )
  const legacy = rows(
    validFeature.content,
    '| ' + first + ' | Mobile | Screenshot | | None linked | ❌ Missing |'
  )
  const findings = validate(legacy)
  assert.ok(findings.some((error) => error.includes('unsupported responsibilities Mobile')))
  assert.ok(findings.some((error) => error.includes('missing a proof rationale')))
  assert.ok(findings.some((error) => error.includes('unsupported expected coverage Screenshot')))
  const moved = rows(
    validFeature.content + '\n## US-EXAMPLE-002: Another story',
    [
      '| ' + first + ' | Backend | None linked | ❌ Missing |',
      '| AC-US-EXAMPLE-002-99 | Backend | None linked | ❌ Missing |'
    ].join('\n')
  )
  const mismatches = validate(moved)
  assert.ok(
    mismatches.some((error) =>
      error.includes('under US-EXAMPLE-002, but it belongs to US-EXAMPLE-001')
    )
  )
  assert.ok(
    mismatches.some((error) => error.includes('unknown acceptance criterion AC-US-EXAMPLE-002-99'))
  )
})

test('maps tracked tests to normalized evidence links and keeps only static test titles', () => {
  const staticTest = testDocument(
    ['test(name, () => {})', 'it(\`static title\`, () => <div />)', "it('fixed', () => {})"].join(
      '\n'
    ),
    'app/src/orders/Order View.spec.tsx'
  )
  const owner = feature(
    [
      '[test](<../../../app/src/orders/Order%20View.spec.tsx#case>)',
      '[external](https://example.invalid/Order%20View.spec.tsx)',
      '[invalid](%XX)',
      '[outside](../../../../private.ts)',
      '[local](#overview)',
      '[empty anchor](<#overview>)'
    ].join('\n')
  )
  const [record] = summarizeTestFileInventory([], [staticTest], [owner])
  assert.deepEqual(record.titles, ['static title', 'fixed'])
  assert.deepEqual(record.mappingSources, ['canonical evidence'])
  assert.deepEqual(record.featureDocuments, [owner.path])
})

test('preserves evidence layer order and classifies legacy E2E references without a mode', () => {
  const criterion = parseAcceptanceCriteria(validFeature)[0]
  const references = [
    ['app/test/e2e/session.spec.ts', 'integrated'],
    ['app/test/e2e/controls.spec.ts', 'mocked'],
    ['app/test/e2e/legacy.spec.ts', undefined],
    ['app/src/controls.spec.ts'],
    ['backend/session.test.ts'],
    ['contract/test/session.ts'],
    ['dashboard/session.spec.ts'],
    ['scripts/session.test.mjs']
  ].map(([documentPath, e2eMode]) => ({
    id: criterion.id,
    documentPath,
    e2eMode
  }))
  const [summary] = summarizeAcceptanceCriterionCoverage([criterion], references)
  assert.deepEqual(summary.e2eModes.unclassified, ['app/test/e2e/legacy.spec.ts'])
  assert.deepEqual(acceptanceCoverageLabels(summary), [
    'Integrated E2E',
    'Mocked browser',
    'Frontend',
    'Backend',
    'Contract',
    'Dashboard',
    'Unclassified E2E',
    'Other'
  ])
})

test('reports incomplete overview tables and ignores malformed strategy and coverage rows', () => {
  const document = feature(
    [
      '## Proof Strategy Reference',
      '| PS-EXAMPLE | Backend |',
      '## US-EXAMPLE-001: Main',
      '### US-EXAMPLE-001: Main',
      '#### Test Coverage',
      '| AC-US-EXAMPLE-001-01 | Backend |',
      '## Status Overview',
      '|',
      '| US-EXAMPLE-001 | Main | Team | Ready |',
      '## Test Coverage Overview'
    ].join('\n')
  )
  assert.deepEqual(parseProofStrategies(document), [])
  assert.deepEqual(parseAcceptanceCoverageRows(document), [])
  const errors = validateFeatureCoverageStructure([document])
  assert.ok(errors.some((error) => error.includes('must use User Story, Main Journey')))
  assert.ok(
    errors.some((error) => error.includes('must have exactly one User Story and one Status column'))
  )
  assert.ok(!errors.some((error) => error.includes('must list every detailed story once')))
  assert.deepEqual(singleIdCoverageComments(testDocument('/** Ordinary API documentation */')), [])
})

test('reports the expected ratio when an assessable story lacks an overview target', () => {
  const withoutTarget = feature(
    composableFeature.content.replace(/^\| US-EXAMPLE-001 \| ⬜ Planned .*$/m, '|')
  )
  const errors = validateFeatureCoverageStructure([withoutTarget], sharedProofStrategies)
  assert.ok(
    errors.some((error) =>
      error.includes('reports no coverage target for US-EXAMPLE-001; expected 1/2')
    )
  )
})

const combinedRegistry = feature(
  `${sharedProofStrategies.content}
## Strategies

| Strategy | Application | Required Test Types | Meaning |
| --- | --- | --- | --- |
| \`PS-BACKEND-UNIT-E2E\` | Backend | UNIT and E2E | Both types must prove the backend obligation. |
| \`PS-FRONTEND-E2E\` | Frontend | E2E | E2E must prove the client obligation. |
`,
  'docs/testing/proof-strategies.md'
)

const unitTitle = '[AC-US-EXAMPLE-001-01] persists the result'
const e2eTitle = '[AC-US-EXAMPLE-001-01] confirms the persisted result'
const unitReference = `[unit test](../../../backend/src/example/example.test.ts#L1) (examined)`
const e2eReference = `[end-to-end test](../../../app/test/e2e/example.spec.ts#L1) (examined)`
const typedTests = [
  testDocument(
    `test(${JSON.stringify(unitTitle)}, () => { expect(true).toBe(true) })`,
    'backend/src/example/example.test.ts'
  ),
  testDocument(
    `test.describe('journey', { tag: '@integrated' }, () => { test(${JSON.stringify(e2eTitle)}, () => { expect(true).toBe(true) }) })`,
    'app/test/e2e/example.spec.ts'
  )
]

function typedFeature({
  evidence = `UNIT: ${unitReference}; E2E: ${e2eReference}`,
  status = '✅ Met',
  target = '✅ 1/1 met',
  gaps = '—',
  boundary = 'The backend rule and real API hand-off are reviewed.'
} = {}) {
  return feature(`# Example — User Stories

## Status Overview

| User Story | Title | Actor | Status |
| --- | --- | --- | --- |
| US-EXAMPLE-001 | Complete a transaction | User | 🧪 Validation |

## Test Coverage Overview

| User Story | Main Journey | Coverage Target | Gaps |
| --- | --- | --- | --- |
| US-EXAMPLE-001 | ✅ Integrated | ${target} | ${gaps} |

[Proof strategies](../../testing/proof-strategies.md)

## US-EXAMPLE-001: Complete a Transaction

### Acceptance Criteria

#### Happy Path

- [x] \`AC-US-EXAMPLE-001-01\` The result is persisted.

### Test Coverage

| Acceptance Criterion | Proof Strategy | Boundary and Rationale | Current Evidence | Status |
| --- | --- | --- | --- | --- |
| \`AC-US-EXAMPLE-001-01\` | \`PS-BACKEND-UNIT-E2E\` | ${boundary} | ${evidence} | ${status} |
`)
}

// Historical fixtures use the former five-column draft. Translate them into
// the current four-column contract, preserving the boundary as adjacent text.
function currentProofFixture(document) {
  const output = []
  let converting = false
  let details = []
  const flush = () => {
    if (details.length) output.push('', ...details)
    details = []
    converting = false
  }
  for (const line of document.content.split('\n')) {
    if (
      line.startsWith(
        '| Acceptance Criterion | Proof Strategy | Boundary and Rationale | Current Evidence | Status |'
      )
    ) {
      flush()
      output.push('| Acceptance Criterion | Proof Strategy | Current Evidence | Status |')
      converting = true
      continue
    }
    if (converting && line.startsWith('|')) {
      const cells = line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim())
      if (cells.length === 5 && /^:?-+:?$/.test(cells[0])) {
        output.push('| --- | --- | --- | --- |')
      } else if (cells.length === 5 && /^`AC-US-/.test(cells[0])) {
        output.push(`| ${cells[0]} | ${cells[1]} | ${cells[3]} | ${cells[4]} |`)
        if (cells[2]) details.push(`- ${cells[0]} / ${cells[1]}: ${cells[2]}`)
      } else output.push(line)
      continue
    }
    if (converting) flush()
    output.push(line)
  }
  flush()
  return feature(output.join('\n'), document.path)
}

function validateTyped(document, tests = typedTests, registry = combinedRegistry) {
  return validateAcceptanceCriteriaTraceability({
    featureDocuments: [currentProofFixture(document)],
    proofStrategyDocument: registry,
    testDocuments: tests,
    enforceFeatureCoverage: true
  }).errors
}

test('recognizes four-column assessments and accepts an explicit human attestation', () => {
  const document = currentProofFixture(typedFeature())
  const [row] = parseAcceptanceCoverageRows(document)
  assert.equal(row.schema, 'composable')
  assert.equal(row.boundary, 'The backend rule and real API hand-off are reviewed.')
  assert.deepEqual(validateTyped(document), [])
})

test('requires all composable test types and resolvable examined evidence before Met', () => {
  for (const evidence of [
    `UNIT: ${unitReference}`,
    `UNIT: ${unitReference}; E2E: None linked`,
    `UNIT: ${unitReference}; E2E: Not assessed`,
    `UNIT: ${unitReference}; E2E: ${e2eReference.replace('(examined)', '(unexamined)')}`,
    `UNIT: ${unitReference}; E2E: [unknown](../../../app/test/e2e/absent.spec.ts#missing) (examined)`,
    `UNIT: ${unitReference}; E2E: ${unitReference}`
  ])
    assert.notDeepEqual(validateTyped(typedFeature({ evidence })), [])

  assert.deepEqual(
    validateTyped(
      typedFeature({
        evidence: `UNIT: ${unitReference}; E2E: Not assessed`,
        status: '🔎 Unverified',
        target: '🔎 Not assessed',
        gaps: 'The E2E proof is not assessed.'
      })
    ),
    []
  )
})

test('fails closed when a mocked E2E boundary cannot be verified from the structured record', () => {
  const mocked = testDocument(
    `test.describe('journey', { tag: '@mocked' }, () => { test(${JSON.stringify(e2eTitle)}, () => { expect(true).toBe(true) }) })`,
    'app/test/e2e/example.spec.ts'
  )
  assert.ok(
    validateTyped(typedFeature(), [typedTests[0], mocked]).some((error) =>
      error.includes('cannot validate the E2E boundary')
    )
  )
})

test('keeps unverified and pending composable assessments out of numeric overviews', () => {
  for (const status of ['🔎 Unverified', '📝 Pending']) {
    const document = typedFeature({ status })
    assert.ok(validateTyped(document).some((error) => error.includes('must report Not assessed')))
    assert.deepEqual(
      validateTyped(
        typedFeature({
          status,
          boundary:
            status === '📝 Pending'
              ? '[Decision pending: the proof boundary is undecided.]'
              : 'Assertions are unreviewed.',
          target: '🔎 Not assessed',
          gaps: 'Evidence remains unassessed.'
        })
      ),
      []
    )
  }
})

test('requires an explicit unresolved decision for Pending', () => {
  const document = typedFeature({
    status: '📝 Pending',
    target: '🔎 Not assessed',
    gaps: 'Decision pending.'
  })
  assert.ok(validateTyped(document).some((error) => error.includes('must name the pending')))
})

test('rejects invalid composable registries, duplicate types, rows and missing boundaries', () => {
  const duplicateType = feature(
    combinedRegistry.content
      .replaceAll('PS-BACKEND-UNIT-E2E', 'PS-BACKEND-UNIT-UNIT')
      .replace('UNIT and E2E', 'UNIT and UNIT'),
    combinedRegistry.path
  )
  assert.ok(
    validateTyped(typedFeature(), typedTests, duplicateType).some((error) =>
      error.includes('invalid composable proof strategy')
    )
  )
  assert.ok(
    validateTyped(typedFeature({ boundary: '' })).some((error) =>
      error.includes('missing the boundary')
    )
  )
  const document = typedFeature()
  const row = document.content
    .split('\n')
    .find((line) => line.startsWith('| `AC-US-EXAMPLE-001-01`'))
  assert.ok(
    validateTyped(feature(document.content.replace(row, `${row}\n${row}`))).some((error) =>
      error.includes('duplicates proof strategy')
    )
  )
  assert.ok(
    validateTyped(feature(document.content.replace('✅ 1/1 met', '✅ 2/2 met'))).some((error) =>
      error.includes('expected 1/1')
    )
  )
})

test('accepts Covers immediately adjacent to the represented test but not an unrelated test', () => {
  const title = 'proves the operation and its audit record'
  const comment = '/**\n * Covers:\n * - [AC-US-EXAMPLE-001-01]\n * - [AC-US-EXAMPLE-001-02]\n */'
  const e2e = testDocument(
    `test.describe('journey', { tag: '@integrated' }, () => { ${comment}\n test(${JSON.stringify(title)}, () => { expect(true).toBe(true) }) })`,
    'app/test/e2e/example.spec.ts'
  )
  const reference = `[end-to-end test](../../../app/test/e2e/example.spec.ts#L6) (examined)`
  const second = '- [x] `AC-US-EXAMPLE-001-02` The audit record is available.'
  const document = feature(
    typedFeature({ evidence: `UNIT: ${unitReference}; E2E: ${reference}` })
      .content.replace(
        '- [x] `AC-US-EXAMPLE-001-01` The result is persisted.',
        `- [x] \`AC-US-EXAMPLE-001-01\` The result is persisted.\n${second}`
      )
      .replace('✅ 1/1 met', '🔎 Not assessed')
      .replace(
        '✅ Integrated | 🔎 Not assessed | —',
        '✅ Integrated | 🔎 Not assessed | Another criterion is unassessed.'
      )
      .replace(
        '| `AC-US-EXAMPLE-001-01` | `PS-BACKEND-UNIT-E2E`',
        '| `AC-US-EXAMPLE-001-02` | `PS-BACKEND-UNIT-E2E` | Audit. | UNIT: Not assessed; E2E: Not assessed | 🔎 Unverified |\n| `AC-US-EXAMPLE-001-01` | `PS-BACKEND-UNIT-E2E`'
      )
  )
  assert.deepEqual(validateTyped(document, [typedTests[0], e2e]), [])
  const unrelated = testDocument(
    `test.describe('journey', { tag: '@integrated' }, () => { ${comment}\n test('another test', () => { expect(true).toBe(true) }); test(${JSON.stringify(title)}, () => { expect(true).toBe(true) }) })`,
    e2e.path
  )
  assert.ok(
    validateTyped(document, [typedTests[0], unrelated]).some((error) =>
      error.includes('cannot resolve an examined representative test')
    )
  )
})

test('does not count an E2E test as UNIT or infer a mixed-boundary proof from tags alone', () => {
  const testFile = testDocument(
    `test.describe('journey', { tag: '@integrated' }, () => {\n test(${JSON.stringify(unitTitle)}, () => { expect(true).toBe(true) });\n test(${JSON.stringify(e2eTitle)}, () => { expect(true).toBe(true) })\n})`,
    'app/test/e2e/example.spec.ts'
  )
  const mistakenUnit = `[unit test](../../../app/test/e2e/example.spec.ts#L2) (examined)`
  const sameFileE2e = `[end-to-end test](../../../app/test/e2e/example.spec.ts#L3) (examined)`
  assert.ok(
    validateTyped(typedFeature({ evidence: `UNIT: ${mistakenUnit}; E2E: ${sameFileE2e}` }), [
      testFile
    ]).some((error) => error.includes('cannot verify the application layer'))
  )
})

test('allows reviewed partial references to jointly support an explicit Met attestation', () => {
  const otherTitle = '[AC-US-EXAMPLE-001-01] preserves the audit record'
  const otherRef = `[additional unit test](../../../backend/src/example/example.test.ts#L2) (examined, insufficient)`
  const unitFile = testDocument(
    `test(${JSON.stringify(unitTitle)}, () => { expect(true).toBe(true) });\ntest(${JSON.stringify(otherTitle)}, () => { expect(true).toBe(true) })`,
    'backend/src/example/example.test.ts'
  )
  assert.deepEqual(
    validateTyped(
      typedFeature({
        evidence: `UNIT: ${unitReference} + ${otherRef}; E2E: ${e2eReference}`
      }),
      [unitFile, typedTests[1]]
    ),
    []
  )
  assert.deepEqual(
    validateTyped(
      typedFeature({
        evidence: `UNIT: ${unitReference}+${otherRef}; E2E: ${e2eReference}`
      }),
      [unitFile, typedTests[1]]
    ),
    []
  )
})

test('keeps unsupported composable status assessments fail-closed', () => {
  for (const status of ['⚠️ Insufficient', '❌ Missing']) {
    const document = typedFeature({
      status,
      target: '🔎 Not assessed',
      gaps: 'Coverage is not assessed.'
    })
    assert.ok(
      validateTyped(document).some((error) =>
        error.includes(status === '⚠️ Insufficient' ? 'assessed gap' : 'assessed absence scope')
      )
    )
  }
})

test('rejects unrelated suite tags, skipped or empty tests, and malformed five-column rows', () => {
  const ac = 'AC-US-EXAMPLE-001-01'
  const title = `[${ac}] confirms the persisted result`
  const reference = `[test](../../../app/test/e2e/example.spec.ts#L1) (examined)`
  const document = typedFeature({
    evidence: `UNIT: ${unitReference}; E2E: ${reference}`
  })
  const cases = [
    `test.describe('other', { tag: '@integrated' }, () => { test('other', () => { expect(true).toBe(true) }) }); test(${JSON.stringify(title)}, () => { expect(true).toBe(true) })`,
    `test.describe('journey', { tag: '@integrated' }, () => { test.todo(${JSON.stringify(title)}) })`,
    `test.describe('journey', { tag: '@integrated' }, () => { test(${JSON.stringify(title)}, () => {}) })`,
    `test.describe('journey', { tag: '@integrated' }, () => { test(${JSON.stringify(title)}, () => { test.skip(); expect(true).toBe(true) }) })`
  ]
  for (const content of cases) {
    const e2e = testDocument(content, 'app/test/e2e/example.spec.ts')
    assert.notDeepEqual(validateTyped(document, [typedTests[0], e2e]), [])
  }
  const malformed = `| \`${ac}\` | \`PS-BACKEND-UNIT-E2E\` | another | boundary | evidence | extra | unknown |`
  assert.ok(
    validateTyped(feature(`${document.content}\n${malformed}\n`)).some((error) =>
      error.includes('malformed test-coverage row')
    )
  )
})

test('rejects conflicting project-wide type order and invalid composable registry rows', () => {
  const reversed = feature(
    `${combinedRegistry.content}\n| \`PS-FRONTEND-E2E-UNIT\` | Frontend | E2E and UNIT | Both. |`,
    combinedRegistry.path
  )
  assert.ok(
    validateTyped(typedFeature(), typedTests, reversed).some((error) =>
      error.includes('test-type order')
    )
  )
  const invalid = feature(
    `${combinedRegistry.content}\n| \`PS-FRONTEND-unit\` | Frontend | unit | Lowercase. |`,
    combinedRegistry.path
  )
  assert.ok(
    validateTyped(typedFeature(), typedTests, invalid).some((error) =>
      error.includes('invalid composable proof strategy')
    )
  )
})

test('does not allow a single explicitly insufficient reference to claim Met', () => {
  const incomplete = unitReference.replace('(examined)', '(examined, insufficient)')
  assert.ok(
    validateTyped(typedFeature({ evidence: `UNIT: ${incomplete}; E2E: ${e2eReference}` })).some(
      (error) => error.includes('only one insufficient reference')
    )
  )
})

test('does not treat a mocked browser journey as integrated E2E', () => {
  const mocked = testDocument(
    `test.describe('journey', { tag: '@mocked' }, () => { test(${JSON.stringify(e2eTitle)}, () => { expect(true).toBe(true) }) })`,
    'app/test/e2e/example.spec.ts'
  )
  const document = typedFeature({
    boundary:
      'Client result. [E2E mock accepted: the service is intentionally simulated for this client obligation.]'
  })
  assert.ok(
    validateTyped(document, [typedTests[0], mocked]).some((error) =>
      error.includes('cannot validate the E2E boundary')
    )
  )
})

test('requires an explicit assessed absence instead of inferring missing tests from None linked', () => {
  const options = {
    evidence: 'UNIT: None linked; E2E: None linked',
    status: '❌ Missing',
    target: '❌ 0/1 met',
    gaps: '`AC-US-EXAMPLE-001-01`'
  }
  assert.ok(
    validateTyped(typedFeature(options)).some((error) => error.includes('assessed absence scope'))
  )
  assert.deepEqual(
    validateTyped(
      typedFeature({
        ...options,
        boundary:
          '[Absence assessed: representative UNIT and E2E tests for this criterion were reviewed.]'
      })
    ),
    []
  )
  assert.notDeepEqual(
    validateTyped(
      typedFeature({
        ...options,
        evidence: 'UNIT: None linked; E2E: Not assessed',
        boundary: '[Absence assessed: tests checked.]'
      })
    ),
    []
  )
})

test('requires examined evidence and an explicitly assessed gap for Insufficient', () => {
  const options = {
    evidence: `UNIT: ${unitReference}; E2E: None linked`,
    status: '⚠️ Insufficient',
    target: '❌ 0/1 met',
    gaps: '`AC-US-EXAMPLE-001-01`'
  }
  assert.ok(validateTyped(typedFeature(options)).some((error) => error.includes('assessed gap')))
  assert.deepEqual(
    validateTyped(
      typedFeature({
        ...options,
        boundary: '[Gap assessed: the real API hand-off lacks an assessed E2E test.]'
      })
    ),
    []
  )
  assert.notDeepEqual(
    validateTyped(
      typedFeature({
        ...options,
        evidence: `UNIT: ${unitReference}; E2E: Not assessed`,
        boundary: '[Gap assessed: scope reviewed.]'
      })
    ),
    []
  )
})

test('accepts a reviewed classification without a title marker and requires the application layer', () => {
  const integrationTitle = '[AC-US-EXAMPLE-001-01] persists the result'
  const integrationRef = `[backend test](../../../backend/src/example/example.test.ts#L1) (examined)`
  const integration = testDocument(
    `test(${JSON.stringify(integrationTitle)}, () => { expect(true).toBe(true) })`,
    'backend/src/example/example.test.ts'
  )
  assert.deepEqual(
    validateTyped(
      typedFeature({
        evidence: `UNIT: ${integrationRef}; E2E: ${e2eReference}`
      }),
      [integration, typedTests[1]]
    ),
    []
  )

  const frontendRef = `[frontend test](../../../app/src/example/example.test.ts#L1) (examined)`
  const frontend = testDocument(
    `test(${JSON.stringify(unitTitle)}, () => { expect(true).toBe(true) })`,
    'app/src/example/example.test.ts'
  )
  assert.ok(
    validateTyped(typedFeature({ evidence: `UNIT: ${frontendRef}; E2E: ${e2eReference}` }), [
      frontend,
      typedTests[1]
    ]).some((error) => error.includes('application layer'))
  )
})

test('allows one E2E test to support distinct applications when each criterion obligation is attested', () => {
  const document = typedFeature()
  const row = document.content
    .split('\n')
    .find((line) => line.startsWith('| `AC-US-EXAMPLE-001-01`'))
  const frontendRow = `| \`AC-US-EXAMPLE-001-01\` | \`PS-FRONTEND-E2E\` | Client display through the real hand-off. | E2E: ${e2eReference} | ✅ Met |`
  assert.deepEqual(
    validateTyped(feature(document.content.replace(row, `${row}\n${frontendRow}`))),
    []
  )
})

test('does not accept an unknown application classification as Met', () => {
  const registry = feature(
    `${combinedRegistry.content}\n| \`PS-WORKER-UNIT-E2E\` | Worker | UNIT and E2E | Both. |\n| \`PS-BACKEND-SMOKE-E2E\` | Backend | SMOKE and E2E | Both. |`,
    combinedRegistry.path
  )
  const unknownApp = feature(
    typedFeature().content.replace('PS-BACKEND-UNIT-E2E', 'PS-WORKER-UNIT-E2E')
  )
  assert.ok(
    validateTyped(unknownApp, typedTests, registry).some((error) =>
      error.includes('cannot yet verify the application or test type')
    )
  )
})

test('requires canonical numeric targets and the exact confirmed criterion gaps for new assessments', () => {
  const missing = {
    evidence: 'UNIT: None linked; E2E: None linked',
    status: '❌ Missing',
    target: '❌ 0/1 met',
    gaps: '`AC-US-EXAMPLE-001-01`',
    boundary: '[Absence assessed: the representative test scope was reviewed.]'
  }
  assert.deepEqual(validateTyped(typedFeature(missing)), [])
  for (const overrides of [
    { gaps: '—' },
    { gaps: '`AC-US-EXAMPLE-001-02`' },
    { target: '⚠️ 0/1 met' },
    { target: '❌ 0/1' }
  ])
    assert.notDeepEqual(validateTyped(typedFeature({ ...missing, ...overrides })), [])
  assert.notDeepEqual(validateTyped(typedFeature({ gaps: '`AC-US-EXAMPLE-001-01`' })), [])
})

test('rejects semantically duplicated strategy IDs with reversed test types', () => {
  const registry = feature(
    `${combinedRegistry.content}\n| \`PS-BACKEND-E2E-UNIT\` | Backend | E2E and UNIT | Both. |`,
    combinedRegistry.path
  )
  assert.ok(
    validateTyped(typedFeature(), typedTests, registry).some((error) =>
      error.includes('different type order')
    )
  )
})

test('counts one criterion once when the same application has multiple cumulative strategies', () => {
  const registry = feature(
    `${combinedRegistry.content}\n| \`PS-BACKEND-UNIT\` | Backend | UNIT | Backend rule. |\n| \`PS-BACKEND-E2E\` | Backend | E2E | Backend journey. |`,
    combinedRegistry.path
  )
  const document = typedFeature()
  const oldRow = document.content
    .split('\n')
    .find((line) => line.startsWith('| `AC-US-EXAMPLE-001-01`'))
  const rows = [
    `| \`AC-US-EXAMPLE-001-01\` | \`PS-BACKEND-UNIT\` | Backend validation. | UNIT: ${unitReference} | ✅ Met |`,
    `| \`AC-US-EXAMPLE-001-01\` | \`PS-BACKEND-E2E\` | Real API hand-off. | E2E: ${e2eReference} | ✅ Met |`
  ]
  assert.deepEqual(
    validateTyped(feature(document.content.replace(oldRow, rows.join('\n'))), typedTests, registry),
    []
  )
  const incomplete = rows[1].replace(
    `Real API hand-off. | E2E: ${e2eReference} | ✅ Met`,
    '[Absence assessed: backend E2E scope was reviewed.] | E2E: None linked | ❌ Missing'
  )
  const notCovered = feature(
    document.content
      .replace(oldRow, [rows[0], incomplete].join('\n'))
      .replace('✅ 1/1 met | —', '❌ 0/1 met | `AC-US-EXAMPLE-001-01`')
  )
  assert.deepEqual(validateTyped(notCovered, typedTests, registry), [])
})

test('migrates one criterion within a mixed story without duplicating or weakening legacy criteria', () => {
  const registry = feature(
    `${combinedRegistry.content}\n| \`PS-BACKEND-UNIT\` | Backend | UNIT | Backend rule. |\n| \`PS-FRONTEND-UNIT\` | Frontend | UNIT | Frontend rule. |`,
    combinedRegistry.path
  )
  const partialTitle = '[AC-US-EXAMPLE-001-02] rejects some invalid inputs'
  const partialRef = `[backend test](../../../backend/src/example/partial.test.ts#L1) (examined, insufficient)`
  const partialTest = testDocument(
    `test(${JSON.stringify(partialTitle)}, () => { expect(true).toBe(true) })`,
    'backend/src/example/partial.test.ts'
  )
  const oldRows = composableFeature.content
    .split('\n')
    .filter((line) => line.startsWith('| `AC-US-EXAMPLE-001-02`'))
  const replacement = [
    '| Acceptance Criterion | Proof Strategy | Boundary and Rationale | Current Evidence | Status |',
    '| --- | --- | --- | --- | --- |',
    `| \`AC-US-EXAMPLE-001-02\` | \`PS-BACKEND-UNIT\` | [Gap assessed: the backend validation remains incomplete.] | UNIT: ${partialRef} | ⚠️ Insufficient |`,
    '| `AC-US-EXAMPLE-001-02` | `PS-FRONTEND-UNIT` | [Absence assessed: the representative frontend test scope was searched.] | UNIT: None linked | ❌ Missing |'
  ].join('\n')
  let text = composableFeature.content.replace(
    '- [x] `AC-US-EXAMPLE-001-02`',
    '- [ ] `AC-US-EXAMPLE-001-02`'
  )
  text = text.replace(oldRows.join('\n'), replacement)
  const result = feature(text)
  assert.deepEqual(validateTyped(result, [...composableTests, partialTest], registry), [])
  assert.ok(
    validateTyped(
      feature(text.replace('AC-US-EXAMPLE-001-02 |', '— |')),
      [...composableTests, partialTest],
      registry
    ).some((error) => error.includes('gap consistently'))
  )
  const duplicate = feature(text.replace(replacement, `${oldRows[0]}\n${replacement}`))
  assert.ok(
    validateTyped(duplicate, [...composableTests, partialTest], registry).some((error) =>
      error.includes('cannot mix legacy and composable assessments')
    )
  )
})

test('compresses at least three consecutive confirmed gaps without filling retired IDs', () => {
  const base = typedFeature({
    evidence: 'UNIT: None linked; E2E: None linked',
    status: '❌ Missing',
    target: '❌ 0/3 met',
    gaps: '`AC-US-EXAMPLE-001-01`–`AC-US-EXAMPLE-001-03`',
    boundary: '[Absence assessed: representative test scope was searched.]'
  })
  const criterion = '- [x] `AC-US-EXAMPLE-001-01` The result is persisted.'
  const row = base.content.split('\n').find((line) => line.startsWith('| `AC-US-EXAMPLE-001-01`'))
  let text = base.content.replace(
    criterion,
    [criterion, criterion.replaceAll('-01', '-02'), criterion.replaceAll('-01', '-03')].join('\n')
  )
  text = text.replace(
    row,
    [row, row.replaceAll('-01', '-02'), row.replaceAll('-01', '-03')].join('\n')
  )
  assert.deepEqual(validateTyped(feature(text), []), [])
  assert.ok(
    validateTyped(
      feature(
        text.replace(
          '`AC-US-EXAMPLE-001-01`–`AC-US-EXAMPLE-001-03`',
          '`AC-US-EXAMPLE-001-01`, `AC-US-EXAMPLE-001-02`, `AC-US-EXAMPLE-001-03`'
        )
      ),
      []
    ).some((error) => error.includes('confirmed composable coverage gaps'))
  )
  const retired = text
    .replaceAll('AC-US-EXAMPLE-001-02', 'AC-US-EXAMPLE-001-04')
    .replace(
      '`AC-US-EXAMPLE-001-01`–`AC-US-EXAMPLE-001-03`',
      '`AC-US-EXAMPLE-001-01`, `AC-US-EXAMPLE-001-03`, `AC-US-EXAMPLE-001-04`'
    )
  assert.deepEqual(validateTyped(feature(retired), []), [])
})

test('requires a clickable line anchor on exactly one representative test declaration', () => {
  assert.ok(
    validateTyped(
      typedFeature({
        evidence: `UNIT: ${unitReference.replace('#L1', '#L2')}; E2E: ${e2eReference}`
      })
    ).some((error) => error.includes('cannot resolve an examined representative test'))
  )
  const ambiguous = testDocument(
    `test(${JSON.stringify(unitTitle)}, () => { expect(true).toBe(true) }); test('another case', () => { expect(true).toBe(true) })`,
    'backend/src/example/example.test.ts'
  )
  assert.ok(
    validateTyped(typedFeature(), [ambiguous, typedTests[1]]).some((error) =>
      error.includes('cannot resolve an examined representative test')
    )
  )
})

test('retains confirmed criterion gaps when another composable proof is unassessed', () => {
  const document = typedFeature({
    evidence: 'UNIT: None linked; E2E: None linked',
    status: '❌ Missing',
    target: '🔎 Not assessed',
    gaps: 'Not assessed',
    boundary: '[Absence assessed: the representative scope was reviewed.]'
  })
  assert.ok(
    validateTyped(document, []).some((error) =>
      error.includes('must retain the confirmed coverage gap')
    )
  )
  const withGap = feature(
    document.content.replace(
      '| 🔎 Not assessed | Not assessed |',
      '| 🔎 Not assessed | `AC-US-EXAMPLE-001-01`, another obligation is unassessed |'
    )
  )
  assert.deepEqual(validateTyped(withGap, []), [])
  const explanationWithUnknownId = feature(
    withGap.content.replace(
      '`AC-US-EXAMPLE-001-01`, another obligation is unassessed',
      '`AC-US-EXAMPLE-001-01`, review assertions for AC-US-EXAMPLE-001-99.'
    )
  )
  assert.deepEqual(validateTyped(explanationWithUnknownId, []), [])
  const falseGap = feature(
    withGap.content.replace(
      '`AC-US-EXAMPLE-001-01`, another obligation is unassessed',
      '`AC-US-EXAMPLE-001-01`, `AC-US-EXAMPLE-001-99`, another obligation is unassessed'
    )
  )
  assert.ok(
    validateTyped(falseGap, []).some((error) => error.includes('unconfirmed coverage gaps'))
  )
})

test('does not accept a test inside a skipped, conditional or nested Vitest suite as Met', () => {
  const cases = [
    `describe.skip('suite', () => { it(${JSON.stringify(unitTitle)}, () => { expect(true).toBe(true) }) })`,
    `describe.skipIf(true)('suite', () => { it(${JSON.stringify(unitTitle)}, () => { expect(true).toBe(true) }) })`,
    `describe.runIf(false)('suite', () => { it(${JSON.stringify(unitTitle)}, () => { expect(true).toBe(true) }) })`,
    `describe('outer', () => { describe.skip('inner', () => { it(${JSON.stringify(unitTitle)}, () => { expect(true).toBe(true) }) }) })`
  ]
  for (const content of cases) {
    const unit = testDocument(content, 'backend/src/example/example.test.ts')
    assert.ok(
      validateTyped(typedFeature(), [unit, typedTests[1]]).some((error) =>
        error.includes('cannot resolve an examined representative test')
      )
    )
  }
})

test('rejects one test claimed as different types across strategies for the same criterion', () => {
  const registry = feature(
    `${combinedRegistry.content}\n| \`PS-BACKEND-UNIT\` | Backend | UNIT | Backend unit. |\n| \`PS-BACKEND-INTEGRATION\` | Backend | INTEGRATION | Backend integration. |`,
    combinedRegistry.path
  )
  const title = '[AC-US-EXAMPLE-001-01] verifies the result'
  const sharedTest = testDocument(
    `test(${JSON.stringify(title)}, () => { expect(true).toBe(true) })`,
    'backend/src/example/example.test.ts'
  )
  const reference = '[test](../../../backend/src/example/example.test.ts#L1) (examined)'
  const document = typedFeature()
  const oldRow = document.content
    .split('\n')
    .find((line) => line.startsWith('| `AC-US-EXAMPLE-001-01`'))
  const rows = [
    `| \`AC-US-EXAMPLE-001-01\` | \`PS-BACKEND-UNIT\` | The unit rule. | UNIT: ${reference} | ✅ Met |`,
    `| \`AC-US-EXAMPLE-001-01\` | \`PS-BACKEND-INTEGRATION\` | The integration boundary. | INTEGRATION: ${reference} | ✅ Met |`
  ]
  const errors = validateTyped(
    feature(document.content.replace(oldRow, rows.join('\n'))),
    [sharedTest],
    registry
  )
  assert.ok(errors.some((error) => error.includes('same test as different types')))
})

const applicationRegistry = feature(
  `${sharedProofStrategies.content}
## Applications and test types

Test type order: \`UNIT\`, \`BROWSER\`, \`E2E\`.

### BACKEND

| Test type | Meaning |
| --- | --- |
| \`UNIT\` | Focused backend proof. |
| \`E2E\` | Integrated backend journey. |

### FRONTEND

| Test type | Meaning |
| --- | --- |
| \`UNIT\` | Focused frontend proof. |
| \`BROWSER\` | Browser acceptance proof. |
| \`E2E\` | Integrated browser journey. |

### DASHBOARD

| Test type | Meaning |
| --- | --- |
| \`UNIT\` | Focused dashboard proof. |
`,
  'docs/testing/proof-strategies.md'
)

test('composes registered types from application tables with four coverage columns', () => {
  assert.deepEqual(validateTyped(typedFeature(), typedTests, applicationRegistry), [])
  const reversed = feature(
    typedFeature().content.replaceAll('PS-BACKEND-UNIT-E2E', 'PS-BACKEND-E2E-UNIT')
  )
  assert.ok(
    validateTyped(reversed, typedTests, applicationRegistry).some((error) =>
      error.includes('unknown composable proof strategy')
    )
  )
  const undeclared = feature(
    typedFeature().content.replaceAll('PS-BACKEND-UNIT-E2E', 'PS-BACKEND-INTEGRATION')
  )
  assert.ok(
    validateTyped(undeclared, typedTests, applicationRegistry).some((error) =>
      error.includes('unknown composable proof strategy')
    )
  )
})

test('rejects malformed or conflicting application vocabularies', () => {
  for (const content of [
    applicationRegistry.content.replace(
      '`UNIT` | Focused backend proof.',
      '`unit` | Focused backend proof.'
    ),
    applicationRegistry.content.replace(
      'Test type order: `UNIT`, `BROWSER`, `E2E`.',
      'Test type order: `E2E`, `UNIT`, `BROWSER`.'
    ),
    applicationRegistry.content.replace(
      '| `UNIT` | Focused backend proof. |',
      '| `UNIT` | Focused backend proof. |\n| `UNIT` | Duplicate. |'
    )
  ]) {
    assert.notDeepEqual(
      validateTyped(typedFeature(), typedTests, feature(content, applicationRegistry.path)),
      []
    )
  }
})

test('requires adjacent boundary detail and rejects five-column proof assessments', () => {
  const old = typedFeature()
  const direct = validateAcceptanceCriteriaTraceability({
    featureDocuments: [old],
    proofStrategyDocument: applicationRegistry,
    testDocuments: typedTests,
    enforceFeatureCoverage: true
  }).errors
  assert.ok(direct.some((error) => error.includes('four shared proof assessment columns')))
  const current = currentProofFixture(old)
  const withoutDetail = feature(
    current.content.replace(/^- `AC-US-EXAMPLE-001-01` \/ `PS-BACKEND-UNIT-E2E`:.*$/m, '')
  )
  assert.ok(
    validateTyped(withoutDetail, typedTests, applicationRegistry).some((error) =>
      error.includes('missing the boundary')
    )
  )
})

test('separates browser acceptance from integrated E2E', () => {
  const browser = testDocument(
    `test.describe('browser', { tag: '@browser' }, () => { test(${JSON.stringify(e2eTitle)}, () => { expect(true).toBe(true) }) })`,
    'app/test/e2e/example.spec.ts'
  )
  const document = feature(
    typedFeature({ evidence: `BROWSER: ${e2eReference}` }).content.replaceAll(
      'PS-BACKEND-UNIT-E2E',
      'PS-FRONTEND-BROWSER'
    )
  )
  assert.deepEqual(validateTyped(document, [browser], applicationRegistry), [])
  assert.ok(
    validateTyped(document, [typedTests[1]], applicationRegistry).some((error) =>
      error.includes('browser-acceptance boundary')
    )
  )
})

test('reads wrapped boundary details and their status attestations after formatting', () => {
  const missing = currentProofFixture(
    typedFeature({
      evidence: 'UNIT: None linked; E2E: None linked',
      status: '❌ Missing',
      target: '❌ 0/1 met',
      gaps: '`AC-US-EXAMPLE-001-01`',
      boundary: '[Absence assessed: the relevant backend unit and integrated journey were checked.]'
    })
  )
  const wrapped = feature(
    missing.content.replace(
      'the relevant backend unit and integrated journey were checked.',
      'the relevant backend unit and\n  integrated journey were checked.'
    )
  )
  assert.deepEqual(validateTyped(wrapped, [], applicationRegistry), [])
})

test('recognizes a statically declared browser profile without a type in the test title', () => {
  const browser = testDocument(
    `const TAGS = ['@browser', '@mocked']; test.describe('browser', { tag: TAGS }, () => { test(${JSON.stringify(e2eTitle)}, () => { expect(true).toBe(true) }) })`,
    'app/test/e2e/example.spec.ts'
  )
  const document = feature(
    typedFeature({ evidence: `BROWSER: ${e2eReference}` }).content.replaceAll(
      'PS-BACKEND-UNIT-E2E',
      'PS-FRONTEND-BROWSER'
    )
  )
  assert.deepEqual(validateTyped(document, [browser], applicationRegistry), [])
})

test('fails closed when a browser profile tag array is shadowed or mutated', () => {
  const document = feature(
    typedFeature({ evidence: `E2E: ${e2eReference}` }).content.replaceAll(
      'PS-BACKEND-UNIT-E2E',
      'PS-FRONTEND-E2E'
    )
  )
  const cases = [
    `const TAGS = ['@integrated']; { const TAGS = ['@mocked']; test.describe('browser', { tag: TAGS }, () => { test(${JSON.stringify(e2eTitle)}, () => { expect(true).toBe(true) }) }) }`,
    `const TAGS = ['@integrated']; TAGS.pop(); test.describe('browser', { tag: TAGS }, () => { test(${JSON.stringify(e2eTitle)}, () => { expect(true).toBe(true) }) })`,
    `const TAGS = ['@integrated']; const alias = TAGS; alias[0] = '@mocked'; test.describe('browser', { tag: TAGS }, () => { test(${JSON.stringify(e2eTitle)}, () => { expect(true).toBe(true) }) })`,
    `const extra = ['@mocked']; test.describe('browser', { tag: ['@integrated', ...extra] }, () => { test(${JSON.stringify(e2eTitle)}, () => { expect(true).toBe(true) }) })`,
    `const extra = ['@mocked']; test.describe('outer', { tag: '@integrated' }, () => { test.describe('inner', { tag: ['@integrated', ...extra] }, () => { test(${JSON.stringify(e2eTitle)}, () => { expect(true).toBe(true) }) }) })`
  ]
  for (const content of cases) {
    const browser = testDocument(content, 'app/test/e2e/example.spec.ts')
    assert.ok(
      validateTyped(document, [browser], applicationRegistry).some((error) =>
        error.includes('cannot validate the E2E boundary')
      )
    )
  }
})

test('accepts an unambiguous unmodified constant integrated profile', () => {
  const browser = testDocument(
    `const TAGS = ['@integrated']; test.describe('journey', { tag: TAGS }, () => { test(${JSON.stringify(e2eTitle)}, () => { expect(true).toBe(true) }) })`,
    'app/test/e2e/example.spec.ts'
  )
  const document = feature(
    typedFeature({ evidence: `E2E: ${e2eReference}` }).content.replaceAll(
      'PS-BACKEND-UNIT-E2E',
      'PS-FRONTEND-E2E'
    )
  )
  assert.deepEqual(validateTyped(document, [browser], applicationRegistry), [])
})
