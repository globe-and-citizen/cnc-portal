import assert from 'node:assert/strict'
import test from 'node:test'
import {
  acceptanceCriterionReferences,
  acceptanceCoverageLabels,
  classifyE2eCoverageMode,
  classifyTestCoverageLayer,
  isBackendE2eSuitePath,
  isContractE2eSuitePath,
  countStaticTestDeclarations,
  extractStaticTestTitles,
  parseAcceptanceCoverageRows,
  validateSingleAssessmentRows,
  parseAcceptanceCriteria,
  parseProofStrategies,
  singleIdCoverageComments,
  summarizeAcceptanceCriterionCoverage,
  summarizeComposableEvidence,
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

const applicationRegistry = feature(
  `${sharedProofStrategies.content}
## Applications and test types

Test type order: ` +
    '`UNIT`, `BROWSER`, `E2E`.' +
    `

### FRONTEND

| Test type | Meaning |
| --- | --- |
| ` +
    '`UNIT`' +
    ` | Local tests. |
| ` +
    '`BROWSER`' +
    ` | Browser acceptance. |
| ` +
    '`E2E`' +
    ` | Integrated journeys. |

### BACKEND

| Test type | Meaning |
| --- | --- |
| ` +
    '`UNIT`' +
    ` | Local tests. |
| ` +
    '`E2E`' +
    ` | Integrated journeys. |

### DASHBOARD

| Test type | Meaning |
| --- | --- |
| ` +
    '`UNIT`' +
    ` | Local tests. |
| ` +
    '`E2E`' +
    ` | Planned journey. |
`,
  'docs/testing/proof-strategies.md'
)

const summaryAc = 'AC-US-EXAMPLE-001-01'
const inventoryDocs = [
  testDocument(
    `test('[${summaryAc}] local', () => { expect(true).toBe(true) })`,
    'app/src/example.spec.ts'
  ),
  testDocument(
    `test('[${summaryAc}] local backend', () => { expect(true).toBe(true) })`,
    'backend/src/example.test.ts'
  ),
  testDocument(
    `test.describe('journey', { tag: '@integrated' }, () => { test('[${summaryAc}] journey', () => { expect(true).toBe(true) }) })`,
    'app/test/e2e/example.spec.ts'
  )
]
function summaryFeature(current = 'FRONTEND-UNIT-E2E + BACKEND-UNIT', status = '🔎 Unverified') {
  return feature(
    `# Example — User Stories

## Status Overview

| User Story | Title | Actor | Status |
| --- | --- | --- | --- |
| US-EXAMPLE-001 | Complete a transaction | User | 🧪 Validation |

## Test Coverage Overview

| User Story | Main Journey | Coverage Target | Gaps |
| --- | --- | --- | --- |
| US-EXAMPLE-001 | ✅ Integrated | 🔎 Not assessed | Assertions remain unassessed. |

[Proof strategies](../../testing/proof-strategies.md)

## US-EXAMPLE-001: Complete a Transaction

### Acceptance Criteria

#### Happy Path

- [x] ` +
      '`AC-US-EXAMPLE-001-01`' +
      ` The result is persisted.

### Test Coverage

| Acceptance Criterion | Proof Strategy | Current Evidence | Status |
| --- | --- | --- | --- |
| ` +
      '`AC-US-EXAMPLE-001-01`' +
      ` | ` +
      '`PS-BACKEND-UNIT`' +
      ` | ${current} | ${status} |
| ` +
      '`AC-US-EXAMPLE-001-01`' +
      ` | ` +
      '`PS-FRONTEND-UNIT-E2E`' +
      ` | ${current} | ${status} |
`
  )
}
function validateSummary(document, tests = inventoryDocs, registry = applicationRegistry) {
  return validateAcceptanceCriteriaTraceability({
    featureDocuments: [document],
    proofStrategyDocument: registry,
    testDocuments: tests,
    enforceFeatureCoverage: false
  }).errors
}

test('accepts reviewed subsets and requires the same evidence on every row', () => {
  assert.deepEqual(validateSummary(summaryFeature('BACKEND-UNIT', '📝 Pending')), [])
  const differentRow = feature(
    summaryFeature('Not assessed').content.replace(
      /Not assessed(?= \| 🔎 Unverified \|\n$)/,
      'BACKEND-UNIT'
    )
  )
  assert.ok(validateSummary(differentRow).some((error) => error.includes('same reviewed evidence')))
})

test('does not infer backend or contract E2E ownership from an integrated frontend reference', () => {
  const references = inventoryDocs.flatMap(acceptanceCriterionReferences)
  assert.deepEqual(summarizeComposableEvidence(summaryAc, references, applicationRegistry), {
    value: 'FRONTEND-UNIT-E2E + BACKEND-UNIT',
    unknown: false
  })
})

test('allows Not assessed or None identified even when unreviewed candidates exist', () => {
  assert.deepEqual(validateSummary(summaryFeature('Not assessed')), [])
  assert.deepEqual(validateSummary(summaryFeature('None identified'), []), [])
  assert.deepEqual(validateSummary(summaryFeature('None identified')), [])
  const unknown = testDocument(
    `test('[${summaryAc}] journey', () => {})`,
    'app/test/e2e/unknown.spec.ts'
  )
  assert.deepEqual(validateSummary(summaryFeature('Not assessed'), [unknown]), [])
})

test('does not promote an unreviewed candidate to reviewed evidence', () => {
  const document = summaryFeature('Not assessed')
  assert.deepEqual(validateSummary(document), [])
  assert.match(document.content, /🔎 Unverified/)
  assert.doesNotMatch(document.content, /✅ Met/)
})

test('validates composed strategies from application tables and permits planned dashboard E2E', () => {
  const planned = feature(
    summaryFeature('Not assessed').content.replaceAll('PS-BACKEND-UNIT', 'PS-DASHBOARD-E2E')
  )
  assert.deepEqual(validateSummary(planned), [])
  const unsupported = feature(
    summaryFeature('Not assessed').content.replaceAll('PS-BACKEND-UNIT', 'PS-BACKEND-INTEGRATION')
  )
  assert.ok(
    validateSummary(unsupported).some((error) =>
      error.includes('unknown composable proof strategy')
    )
  )
})

test('keeps legacy definitions separate from composed strategies', () => {
  const invalidOrder = feature(
    summaryFeature('Not assessed').content.replaceAll(
      'PS-FRONTEND-UNIT-E2E',
      'PS-FRONTEND-E2E-UNIT'
    )
  )
  assert.ok(
    validateSummary(invalidOrder).some((error) =>
      error.includes('unknown composable proof strategy')
    )
  )
})

test('distinguishes browser acceptance from integrated journeys in the inventory', () => {
  const browser = testDocument(
    `test.describe('browser', { tag: '@browser' }, () => { test('[${summaryAc}]', () => { expect(true).toBe(true) }) })`,
    'app/test/e2e/browser.spec.ts'
  )
  const refs = [...inventoryDocs, browser].flatMap(acceptanceCriterionReferences)
  assert.equal(
    summarizeComposableEvidence(summaryAc, refs, applicationRegistry).value,
    'FRONTEND-UNIT-BROWSER-E2E + BACKEND-UNIT'
  )
})

test('requires Met after all strategy types are explicitly reviewed but permits Pending', () => {
  const unreviewed = summaryFeature()
  assert.ok(validateSummary(unreviewed).some((error) => error.includes('must mark')))
  const pending = summaryFeature('FRONTEND-UNIT-E2E + BACKEND-UNIT', '📝 Pending')
  assert.deepEqual(validateSummary(pending), [])
  const met = feature(
    unreviewed.content
      .replaceAll('🔎 Unverified', '✅ Met')
      .replace('🔎 Not assessed | Assertions remain unassessed.', '✅ 1/1 met | —')
  )
  assert.deepEqual(validateSummary(met), [])
})

test('rejects Met with no reviewed evidence', () => {
  for (const [value, tests] of [
    ['None identified', []],
    ['Not assessed', inventoryDocs]
  ]) {
    assert.ok(
      validateSummary(summaryFeature(value, '✅ Met'), tests).some((error) =>
        error.includes('without all required reviewed evidence')
      )
    )
  }
})

test('requires reviewed application unit evidence before Met', () => {
  assert.ok(
    validateSummary(summaryFeature('FRONTEND-UNIT-E2E', '✅ Met'), [
      inventoryDocs[0],
      inventoryDocs[2]
    ]).some((error) => error.includes('without all required reviewed evidence'))
  )
})

test('does not use a frontend journey to satisfy backend or dashboard E2E', () => {
  const document = feature(
    summaryFeature('FRONTEND-UNIT-E2E + BACKEND-UNIT', '✅ Met')
      .content.replaceAll('PS-BACKEND-UNIT', 'PS-BACKEND-E2E')
      .replace('🔎 Not assessed | Assertions remain unassessed.', '✅ 1/1 met | —')
  )
  assert.ok(
    validateSummary(document).some((error) =>
      error.includes('without all required reviewed evidence')
    )
  )
  const dashboard = feature(document.content.replaceAll('PS-BACKEND-E2E', 'PS-DASHBOARD-E2E'))
  assert.ok(
    validateSummary(dashboard).some((error) =>
      error.includes('without all required reviewed evidence')
    )
  )
})

test('keeps an ambiguous browser profile unassessed rather than claiming Met', () => {
  const mixed = testDocument(`test('[${summaryAc}]', () => {})`, 'app/test/e2e/mixed.spec.ts')
  assert.ok(
    validateSummary(summaryFeature('Not assessed', '✅ Met'), [mixed]).some((error) =>
      error.includes('without all required reviewed evidence')
    )
  )
})

test('allows an unresolved proof decision alongside reviewed evidence for a checked criterion', () => {
  const document = feature(
    summaryFeature('FRONTEND-UNIT-E2E + BACKEND-UNIT', '📝 Pending').content.replace(
      '`PS-BACKEND-UNIT` | FRONTEND-UNIT-E2E + BACKEND-UNIT | 📝 Pending',
      'Decision pending | FRONTEND-UNIT-E2E + BACKEND-UNIT | 📝 Pending'
    )
  )
  assert.deepEqual(validateSummary(document), [])
  const incorrect = feature(
    document.content.replace(
      'Decision pending | FRONTEND-UNIT-E2E + BACKEND-UNIT | 📝 Pending',
      'Decision pending | FRONTEND-UNIT-E2E + BACKEND-UNIT | ✅ Met'
    )
  )
  assert.ok(validateSummary(incorrect).some((error) => error.includes('must use Pending')))
})

test('does not accept a comment, skipped test, or unrelated declaration as Met evidence', () => {
  const document = feature(
    summaryFeature('FRONTEND-UNIT-E2E + BACKEND-UNIT', '✅ Met').content.replace(
      '🔎 Not assessed | Assertions remain unassessed.',
      '✅ 1/1 met | —'
    )
  )
  const cases = [
    `// [${summaryAc}]\ntest('unrelated', () => { expect(true).toBe(true) })`,
    `test.skip('[${summaryAc}] skipped', () => { expect(true).toBe(true) })`,
    `describe.skip('suite', () => { test('[${summaryAc}] skipped', () => { expect(true).toBe(true) }) })`,
    `test('[${summaryAc}] empty', () => {})`,
    `test('unrelated', () => { expect('[${summaryAc}]').toBeTruthy() })`
  ]
  for (const content of cases) {
    const invalid = testDocument(content, 'backend/src/example.test.ts')
    assert.ok(
      validateSummary(document, [inventoryDocs[0], invalid, inventoryDocs[2]]).some((error) =>
        error.includes('without an active associated test')
      )
    )
  }
  assert.deepEqual(validateSummary(document, inventoryDocs), [])
})

test('does not classify a criterion from an unrelated browser suite', () => {
  const doc = testDocument(
    `test.describe('unrelated', {tag: '@integrated'}, () => {test('different', () => {expect(true).toBe(true)})}); test('[${summaryAc}] independent', () => {expect(true).toBe(true)})`,
    'app/test/e2e/unrelated.spec.ts'
  )
  const refs = acceptanceCriterionReferences(doc)
  assert.equal(
    summarizeComposableEvidence(summaryAc, refs, applicationRegistry).value,
    'Not assessed'
  )
})

test('associates each criterion with the test profiles of its own declarations', () => {
  const doc = testDocument(
    `test.describe('browser', {tag: '@browser'}, () => {test('[${summaryAc}] local', () => {expect(true).toBe(true)})}); test.describe('integrated', {tag: '@integrated'}, () => {test('[${summaryAc}] journey', () => {expect(true).toBe(true)})})`,
    'app/test/e2e/mixed.spec.ts'
  )
  assert.equal(
    summarizeComposableEvidence(summaryAc, acceptanceCriterionReferences(doc), applicationRegistry)
      .value,
    'FRONTEND-BROWSER-E2E'
  )
})

test('does not interpret an unrelated skip method as a skipped test', () => {
  const active = testDocument(
    `test('[${summaryAc}] saves next page', () => { pagination.skip(1); expect(true).toBe(true) })`,
    'backend/src/example.test.ts'
  )
  const document = feature(
    summaryFeature('FRONTEND-UNIT-E2E + BACKEND-UNIT', '✅ Met').content.replace(
      '🔎 Not assessed | Assertions remain unassessed.',
      '✅ 1/1 met | —'
    )
  )
  assert.deepEqual(validateSummary(document, [inventoryDocs[0], active, inventoryDocs[2]]), [])
})

function backendE2eFeature(evidence = 'BACKEND-E2E') {
  const document = summaryFeature(evidence, '✅ Met')
  const content = document.content
    .replaceAll('PS-BACKEND-UNIT', 'PS-BACKEND-E2E')
    .replace(/^\| `AC-US-EXAMPLE-001-01` \| `PS-FRONTEND-UNIT-E2E`.*\n/m, '')
    .replace('🔎 Not assessed | Assertions remain unassessed.', '✅ 1/1 met | —')
  return feature(content)
}

test('recognizes backend E2E test filenames in the configured Vitest include', () => {
  for (const suffix of ['js', 'mjs', 'cjs', 'ts', 'mts', 'cts', 'jsx', 'tsx']) {
    for (const kind of ['test', 'spec'])
      assert.equal(isBackendE2eSuitePath(`backend/src/example.e2e-${kind}.${suffix}`), true)
  }
  for (const path of [
    'backend/src/example.e2e.test.ts',
    'backend/src/example.test.ts',
    'app/src/example.e2e-test.ts',
    'backend/src/example.e2e-test.py'
  ]) {
    assert.equal(isBackendE2eSuitePath(path), false)
  }
})

test('allows an explicitly reviewed autonomous backend E2E declaration to satisfy backend E2E', () => {
  const suite = testDocument(
    `test('[${summaryAc}] verifies API behavior', async () => { const response = await fetch('/api/example'); expect(response.status).toBe(200) })`,
    'backend/src/example.e2e-test.ts'
  )
  const refs = acceptanceCriterionReferences(suite)
  assert.equal(
    summarizeComposableEvidence(summaryAc, refs, applicationRegistry).value,
    'BACKEND-E2E'
  )
  assert.deepEqual(validateSummary(backendE2eFeature(), [suite]), [])
})

test('does not use a backend unit suite, a skipped E2E, or an unrelated E2E marker as backend E2E proof', () => {
  const body = `test('[${summaryAc}] behavior', () => { expect(true).toBe(true) })`
  const unit = testDocument(body, 'backend/src/example.e2e.test.ts')
  assert.equal(
    summarizeComposableEvidence(summaryAc, acceptanceCriterionReferences(unit), applicationRegistry)
      .value,
    'BACKEND-UNIT'
  )
  assert.ok(
    validateSummary(backendE2eFeature('BACKEND-UNIT'), [unit]).some((error) =>
      error.includes('without all required reviewed evidence')
    )
  )
  for (const content of [
    `test.skip('[${summaryAc}] skipped', () => { expect(true).toBe(true) })`,
    `// [${summaryAc}]\ntest('unrelated', () => { expect(true).toBe(true) })`
  ]) {
    const suite = testDocument(content, 'backend/src/example.e2e-spec.ts')
    assert.ok(
      validateSummary(backendE2eFeature(), [suite]).some(
        (error) =>
          error.includes('without all required reviewed evidence') ||
          error.includes('without an active associated test')
      )
    )
  }
})

const contractRegistry = feature(
  applicationRegistry.content.replace(
    '### DASHBOARD',
    `### CONTRACT

| Test type | Meaning |
| --- | --- |
| \`UNIT\` | Local tests. |
| \`E2E\` | Autonomous contract journey. |

### DASHBOARD`
  ),
  applicationRegistry.path
)

test('requires an E2E test with the same application entry point', () => {
  const backend = testDocument(
    `test('[${summaryAc}] backend journey', () => { expect(true).toBe(true) })`,
    'backend/src/example.e2e-test.ts'
  )
  const contract = testDocument(
    `test('[${summaryAc}] contract journey', () => { expect(true).toBe(true) })`,
    'contract/test/e2e/example.spec.ts'
  )
  assert.equal(isContractE2eSuitePath(contract.path), true)
  assert.equal(isContractE2eSuitePath('contract/test/example.spec.ts'), false)
  const contractFeature = feature(
    backendE2eFeature('BACKEND-E2E').content.replaceAll('PS-BACKEND-E2E', 'PS-CONTRACT-E2E')
  )
  assert.ok(
    validateSummary(contractFeature, [backend], contractRegistry).some((error) =>
      error.includes('without all required reviewed evidence')
    )
  )
  assert.deepEqual(
    validateSummary(
      feature(contractFeature.content.replaceAll('BACKEND-E2E |', 'CONTRACT-E2E |')),
      [contract],
      contractRegistry
    ),
    []
  )
  const frontend = feature(contractFeature.content.replaceAll('PS-CONTRACT-E2E', 'PS-FRONTEND-E2E'))
  assert.ok(
    validateSummary(frontend, [backend], contractRegistry).some((error) =>
      error.includes('without all required reviewed evidence')
    )
  )
})

test('keeps unmodified literal tag constants and rejects ambiguous browser profiles', () => {
  const declaration = `test('[${summaryAc}] journey', () => { expect(true).toBe(true) })`
  const original = testDocument(
    `const TAGS = ['@integrated']; test.describe('journey', { tag: TAGS }, () => { ${declaration} })`,
    'app/test/e2e/example.spec.ts'
  )
  assert.equal(
    summarizeComposableEvidence(
      summaryAc,
      acceptanceCriterionReferences(original),
      applicationRegistry
    ).value,
    'FRONTEND-E2E'
  )
  for (const content of [
    `const TAGS = ['@integrated']; { const TAGS = ['@mocked']; test.describe('journey', { tag: TAGS }, () => { ${declaration} }) }`,
    `const TAGS = ['@integrated']; TAGS.pop(); test.describe('journey', { tag: TAGS }, () => { ${declaration} })`,
    `const TAGS = ['@integrated']; const alias = TAGS; alias[0] = '@mocked'; test.describe('journey', { tag: TAGS }, () => { ${declaration} })`,
    `const extra = ['@mocked']; test.describe('journey', { tag: ['@integrated', ...extra] }, () => { ${declaration} })`,
    `const extra = ['@mocked']; test.describe('outer', { tag: '@integrated' }, () => { test.describe('inner', { tag: ['@integrated', ...extra] }, () => { ${declaration} }) })`
  ]) {
    const document = testDocument(content, 'app/test/e2e/example.spec.ts')
    assert.equal(
      summarizeComposableEvidence(
        summaryAc,
        acceptanceCriterionReferences(document),
        applicationRegistry
      ).value,
      'Not assessed'
    )
  }
})

test('does not identify a test from an unattached AC marker in either backend suite type', () => {
  for (const path of ['backend/src/example.test.ts', 'backend/src/example.e2e-test.ts']) {
    const document = testDocument(
      `// [${summaryAc}]\ntest('unrelated', () => { expect(true).toBe(true) })`,
      path
    )
    assert.equal(
      summarizeComposableEvidence(
        summaryAc,
        acceptanceCriterionReferences(document),
        applicationRegistry
      ).value,
      'Not assessed'
    )
  }
})

function progressFeature(assessments, target, gaps, storyStatus = '🧪 Validation') {
  const document = summaryFeature('Not assessed', '🔎 Unverified').content
  const criterion = '- [x] `AC-US-EXAMPLE-001-01` The result is persisted.'
  const oldRows = document.split('\n').filter((line) => line.startsWith('| `AC-US-EXAMPLE-001-01`'))
  const criteria = assessments.map((_, index) =>
    criterion.replace('001-01`', `001-${String(index + 1).padStart(2, '0')}\``)
  )
  const rows = assessments.map(
    (status, index) =>
      `| \`AC-US-EXAMPLE-001-${String(index + 1).padStart(2, '0')}\` | \`PS-BACKEND-UNIT\` + \`PS-FRONTEND-UNIT-E2E\` | Not assessed | ${status} |`
  )
  return feature(
    document
      .replace('🧪 Validation', storyStatus)
      .replace(criterion, criteria.join('\n'))
      .replace(oldRows.join('\n'), rows.join('\n'))
      .replace('🔎 Not assessed | Assertions remain unassessed.', `${target} | ${gaps}`)
  )
}

test('counts each criterion once and reports mixed assessment progress', () => {
  const document = progressFeature(
    ['✅ Met', '⚠️ Insufficient', '🔎 Unverified', '📝 Pending', '❌ Missing'],
    '⚠️ 1/5 met · 1 insufficient · 1 missing · 1 unverified · 1 pending',
    '`AC-US-EXAMPLE-001-02`, `AC-US-EXAMPLE-001-05`; 1 AC unverified; Proof boundary pending for `AC-US-EXAMPLE-001-04`'
  )
  assert.deepEqual(validateFeatureCoverageStructure([document], applicationRegistry), [])
  const doubled = feature(document.content.replace('1 unverified', '2 unverified'))
  assert.ok(
    validateFeatureCoverageStructure([doubled], applicationRegistry).some((e) =>
      e.includes('expected ⚠️ 1/5 met')
    )
  )
  const falseGap = feature(
    document.content.replace(
      '`AC-US-EXAMPLE-001-05`;',
      '`AC-US-EXAMPLE-001-03`, `AC-US-EXAMPLE-001-05`;'
    )
  )
  assert.ok(
    validateFeatureCoverageStructure([falseGap], applicationRegistry).some((e) =>
      e.includes('must list insufficient and missing')
    )
  )
})

test('keeps partially established proof insufficient even if another obligation is unverified', () => {
  const document = progressFeature(
    ['⚠️ Insufficient', '🔎 Unverified'],
    '⚠️ 0/2 met · 1 insufficient · 1 unverified',
    '`AC-US-EXAMPLE-001-01`; 1 AC unverified'
  )
  assert.deepEqual(validateFeatureCoverageStructure([document], applicationRegistry), [])
  const hiddenGap = feature(
    document.content.replace('`AC-US-EXAMPLE-001-01`; 1 AC unverified', '1 AC unverified')
  )
  assert.ok(
    validateFeatureCoverageStructure([hiddenGap], applicationRegistry).some((e) =>
      e.includes('must list insufficient')
    )
  )
})

test('requires canonical gap ranges and preserves pending decisions', () => {
  const document = progressFeature(
    ['❌ Missing', '❌ Missing', '❌ Missing', '📝 Pending'],
    '❌ 0/4 met · 3 missing · 1 pending',
    '`AC-US-EXAMPLE-001-01`–`AC-US-EXAMPLE-001-03`; Proof boundary pending for `AC-US-EXAMPLE-001-04`'
  )
  assert.deepEqual(validateFeatureCoverageStructure([document], applicationRegistry), [])
  const wrong = feature(document.content.replace('001-03`;', '001-04`;'))
  assert.ok(
    validateFeatureCoverageStructure([wrong], applicationRegistry).some((e) =>
      e.includes('must list insufficient and missing')
    )
  )
  const noDecision = feature(
    document.content.replace('Proof boundary pending for `AC-US-EXAMPLE-001-04`', '1 AC pending')
  )
  assert.ok(
    validateFeatureCoverageStructure([noDecision], applicationRegistry).some((e) =>
      e.includes('must name the pending')
    )
  )
})

test('validates complete, unknown, and decision-pending story summaries', () => {
  for (const [statuses, target, gaps] of [
    [['✅ Met', '✅ Met'], '✅ 2/2 met', '—'],
    [['🔎 Unverified', '🔎 Unverified'], '🔎 0/2 met · 2 unverified', '2 AC unverified'],
    [['📝 Pending', '📝 Pending'], '📝 0/2 met · 2 pending', 'Proof boundary pending for 2 AC']
  ]) {
    const document = progressFeature(statuses, target, gaps)
    assert.deepEqual(validateFeatureCoverageStructure([document], applicationRegistry), [])
  }
  const wrongCount = progressFeature(
    ['📝 Pending'],
    '📝 0/1 met · 1 pending',
    'Proof boundary pending for 11 AC'
  )
  assert.ok(
    validateFeatureCoverageStructure([wrongCount], applicationRegistry).some((error) =>
      error.includes('must identify the pending criteria or their count')
    )
  )
})

test('counts criteria without assessment rows without inferring missing proof', () => {
  const unverified = progressFeature(
    ['🔎 Unverified'],
    '🔎 0/1 met · 1 unverified',
    '1 AC unverified (AC-US-EXAMPLE-001-01)'
  )
  const noRows = feature(unverified.content.replace(/^\| `AC-US-EXAMPLE-001-01`.*\n/gm, ''))
  assert.deepEqual(validateFeatureCoverageStructure([noRows], applicationRegistry), [])
  const missingId = feature(
    noRows.content.replace('1 AC unverified (AC-US-EXAMPLE-001-01)', '1 AC unverified')
  )
  assert.ok(
    validateFeatureCoverageStructure([missingId], applicationRegistry).some((error) =>
      error.includes('identify unverified criteria without assessment rows')
    )
  )
  const draft = feature(
    noRows.content
      .replace('🧪 Validation', '📝 Draft')
      .replace('🔎 0/1 met · 1 unverified', '📝 0/1 met · 1 pending')
      .replace('1 AC unverified (AC-US-EXAMPLE-001-01)', 'Proof boundary pending for 1 AC')
  )
  assert.deepEqual(validateFeatureCoverageStructure([draft], applicationRegistry), [])
})

test('rejects a conflicting registry type order and duplicate application types', () => {
  const conflicting = feature(
    applicationRegistry.content.replace(
      'Test type order: `UNIT`, `BROWSER`, `E2E`.',
      'Test type order: `E2E`, `UNIT`, `BROWSER`.'
    ),
    applicationRegistry.path
  )
  assert.ok(
    validateSummary(summaryFeature('Not assessed'), inventoryDocs, conflicting).some((error) =>
      error.includes('test-type order')
    )
  )
  const duplicate = feature(
    applicationRegistry.content.replace(
      '| `UNIT` | Local tests. |',
      '| `UNIT` | Local tests. |\n| `UNIT` | Duplicate. |'
    ),
    applicationRegistry.path
  )
  assert.ok(
    validateSummary(summaryFeature('Not assessed'), inventoryDocs, duplicate).some((error) =>
      error.includes('invalid application test-type table')
    )
  )
})

test('rejects cycles and semantically duplicated strategies in a transitional explicit registry', () => {
  const header =
    '| Strategy | Application | Required Test Types | Meaning |\n| --- | --- | --- | --- |\n'
  const row = (id, types) => `| \`${id}\` | BACKEND | ${types} | Required evidence. |`
  const cycle = feature(
    `${sharedProofStrategies.content}\n## Strategies\n\n${header}${row('PS-BACKEND-UNIT-BROWSER', 'UNIT and BROWSER')}\n${row('PS-BACKEND-BROWSER-E2E', 'BROWSER and E2E')}\n${row('PS-BACKEND-E2E-UNIT', 'E2E and UNIT')}\n`,
    applicationRegistry.path
  )
  assert.ok(
    validateSummary(summaryFeature('Not assessed'), [], cycle).some((error) =>
      error.includes('test-type order')
    )
  )
  const duplicate = feature(
    `${sharedProofStrategies.content}\n## Strategies\n\n${header}${row('PS-BACKEND-UNIT-E2E', 'UNIT and E2E')}\n${row('PS-BACKEND-E2E-UNIT', 'E2E and UNIT')}\n`,
    applicationRegistry.path
  )
  assert.ok(
    validateSummary(summaryFeature('Not assessed'), [], duplicate).some((error) =>
      error.includes('different type order')
    )
  )
})

test('inherits a criterion from its actual active test suite but not from a skipped suite', () => {
  const body = `describe('[${summaryAc}] backend behavior', () => { test('persists the result', () => { expect(true).toBe(true) }) })`
  const active = testDocument(body, 'backend/src/example.test.ts')
  assert.equal(
    summarizeComposableEvidence(
      summaryAc,
      acceptanceCriterionReferences(active),
      applicationRegistry
    ).value,
    'BACKEND-UNIT'
  )
  const skipped = testDocument(body.replace('describe(', 'describe.skip('), active.path)
  assert.equal(
    summarizeComposableEvidence(
      summaryAc,
      acceptanceCriterionReferences(skipped),
      applicationRegistry
    ).value,
    'Not assessed'
  )
})

test('does not treat Mocha this.skip or a skipping setup hook as active E2E evidence', () => {
  const path = 'contract/test/e2e/example.spec.ts'
  const document = feature(
    backendE2eFeature('CONTRACT-E2E').content.replaceAll('PS-BACKEND-E2E', 'PS-CONTRACT-E2E')
  )
  for (const content of [
    `it('[${summaryAc}] skipped', function () { this.skip(); expect(true).toBe(true) })`,
    `describe('suite', function () { before(function () { this.skip() }); it('[${summaryAc}] skipped', function () { expect(true).toBe(true) }) })`,
    `beforeEach(function () { this.skip() }); it('[${summaryAc}] skipped', function () { expect(true).toBe(true) })`
  ]) {
    const suite = testDocument(content, path)
    assert.ok(
      validateSummary(document, [suite], contractRegistry).some(
        (error) =>
          error.includes('without an active associated test') ||
          error.includes('without all required reviewed evidence')
      )
    )
  }
  const active = testDocument(
    `describe('other', function () { before(function () { this.skip() }) }); describe('active', function () { it('[${summaryAc}] runs', function () { expect(true).toBe(true) }) })`,
    path
  )
  assert.deepEqual(validateSummary(document, [active], contractRegistry), [])
})

test('reports only the reviewed subset even when other candidate tests exist', () => {
  const doc = feature(
    summaryFeature('BACKEND-UNIT').content.replace(
      '`PS-BACKEND-UNIT` | BACKEND-UNIT | 🔎 Unverified',
      '`PS-BACKEND-UNIT` | BACKEND-UNIT | ✅ Met'
    )
  )
  assert.deepEqual(validateSummary(doc), [])
  const unassessed = summaryFeature('Not assessed')
  assert.deepEqual(validateSummary(unassessed), [])
  assert.deepEqual(validateSummary(summaryFeature('None identified', '❌ Missing')), [])
})

test('rejects reviewed tokens without an active associated test and invalid order', () => {
  const noBrowser = summaryFeature('FRONTEND-BROWSER', '📝 Pending')
  assert.ok(
    validateSummary(noBrowser).some((error) => error.includes('without an active associated test'))
  )
  const wrongOrder = summaryFeature('BACKEND-UNIT + FRONTEND-UNIT-E2E', '📝 Pending')
  assert.ok(validateSummary(wrongOrder).some((error) => error.includes('invalid or unordered')))
  const repeated = summaryFeature('FRONTEND-UNIT-UNIT', '📝 Pending')
  assert.ok(validateSummary(repeated).some((error) => error.includes('invalid or unordered')))
})

test('keeps None verified distinct from unassessed and exhaustive absence', () => {
  const insufficient = feature(
    summaryFeature('None verified')
      .content.replace(
        '`PS-BACKEND-UNIT` | None verified | 🔎 Unverified',
        '`PS-BACKEND-UNIT` | None verified | ⚠️ Insufficient'
      )
      .replace(
        'Assertions remain unassessed.',
        '`AC-US-EXAMPLE-001-01`, another obligation is unassessed.'
      )
  )
  assert.deepEqual(validateSummary(insufficient), [])
  const unassessedGap = feature(insufficient.content.replaceAll('None verified', 'Not assessed'))
  assert.ok(
    validateSummary(unassessedGap).some((error) => error.includes('cannot assert a confirmed gap'))
  )
  assert.ok(
    validateSummary(summaryFeature('None verified', '✅ Met')).some((error) =>
      error.includes('without all required reviewed evidence')
    )
  )
})

test('accepts inline code around reviewed summaries or individual groups without weakening comparisons', () => {
  const value = 'FRONTEND-UNIT-E2E + BACKEND-UNIT'
  for (const formatted of [
    `\`${value}\``,
    '`FRONTEND-UNIT-E2E` + `BACKEND-UNIT`',
    '`FRONTEND-UNIT-E2E` + BACKEND-UNIT'
  ]) {
    assert.deepEqual(validateSummary(summaryFeature(formatted, '📝 Pending')), [])
  }
  const mixedFormatting = feature(
    summaryFeature(value, '📝 Pending').content.replace(value, `\`${value}\``)
  )
  assert.deepEqual(validateSummary(mixedFormatting), [])
  assert.ok(
    validateSummary(summaryFeature('`BACKEND-UNIT` + `FRONTEND-UNIT-E2E`', '📝 Pending')).some(
      (error) => error.includes('invalid or unordered')
    )
  )
  assert.ok(
    validateSummary(summaryFeature('`FRONTEND-UNIT`-E2E + BACKEND-UNIT', '📝 Pending')).some(
      (error) => error.includes('invalid or unordered')
    )
  )
  const different = feature(
    summaryFeature(value, '📝 Pending').content.replace(value, '`BACKEND-UNIT`')
  )
  assert.ok(validateSummary(different).some((error) => error.includes('same reviewed evidence')))
})

test('accepts code formatting for reviewed absence without allowing a false status', () => {
  assert.deepEqual(validateSummary(summaryFeature('`None verified`', '📝 Pending')), [])
  assert.ok(
    validateSummary(summaryFeature('`Not assessed`', '❌ Missing')).some((error) =>
      error.includes('cannot assert a confirmed gap')
    )
  )
})

function singleSummary(current, status) {
  const original = summaryFeature(current, status)
  const lines = original.content.split('\n')
  const rows = lines.filter((line) => line.startsWith(`| \`${summaryAc}\``))
  assert.equal(rows.length, 2)
  const combined = `| \`${summaryAc}\` | \`PS-BACKEND-UNIT\` + \`PS-FRONTEND-UNIT-E2E\` | ${current} | ${status} |`
  return feature(original.content.replace(rows.join('\n'), combined))
}

test('groups strategies into one criterion row and requires all proofs for Met', () => {
  const partial = singleSummary('BACKEND-UNIT', '⚠️ Insufficient')
  assert.deepEqual(validateSummary(partial), [])
  assert.deepEqual(validateSummary(singleSummary('BACKEND-UNIT', '📝 Pending')), [])
  assert.ok(
    validateSummary(singleSummary('BACKEND-UNIT', '🔎 Unverified')).some((e) =>
      e.includes('only some strategies')
    )
  )
  assert.ok(
    validateSummary(singleSummary('BACKEND-UNIT', '✅ Met')).some((e) =>
      e.includes('all required reviewed evidence')
    )
  )
  const complete = feature(
    singleSummary('FRONTEND-UNIT-E2E + BACKEND-UNIT', '✅ Met').content.replace(
      '🔎 Not assessed | Assertions remain unassessed.',
      '✅ 1/1 met | —'
    )
  )
  assert.deepEqual(validateSummary(complete), [])
  assert.deepEqual(validateSummary(singleSummary('Not assessed', '🔎 Unverified')), [])
})

test('rejects multiple physical rows and duplicated or unknown strategies', () => {
  assert.equal(validateSingleAssessmentRows(summaryFeature(), applicationRegistry).length, 1)
  assert.deepEqual(
    validateSingleAssessmentRows(
      singleSummary('Not assessed', '🔎 Unverified'),
      applicationRegistry
    ),
    []
  )
  const repeated = feature(
    singleSummary('Not assessed', '🔎 Unverified').content.replace(
      '`PS-FRONTEND-UNIT-E2E`',
      '`PS-BACKEND-UNIT`'
    )
  )
  assert.ok(validateSummary(repeated).some((e) => e.includes('repeats a proof strategy')))
  const unknown = feature(
    singleSummary('Not assessed', '🔎 Unverified').content.replace(
      '`PS-FRONTEND-UNIT-E2E`',
      '`PS-FRONTEND-UNKNOWN`'
    )
  )
  assert.ok(validateSummary(unknown).some((e) => e.includes('unknown composable proof strategy')))
})

test('requires Insufficient for a partially verified multi-type strategy', () => {
  const partial = feature(
    singleSummary('FRONTEND-UNIT', '⚠️ Insufficient').content.replace(
      '`PS-BACKEND-UNIT` + `PS-FRONTEND-UNIT-E2E`',
      '`PS-FRONTEND-UNIT-E2E`'
    )
  )
  assert.deepEqual(validateSummary(partial), [])
  const unverified = feature(partial.content.replace('⚠️ Insufficient', '🔎 Unverified'))
  assert.ok(validateSummary(unverified).some((error) => error.includes('only some strategies')))
})
