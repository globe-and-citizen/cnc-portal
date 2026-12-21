import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import {
  buildDocumentationOwners,
  canonicalDocumentName,
  documentationBaseCommit,
  readCanonicalDocuments,
  sourcePathsFromMarkdown,
  implementationEvidenceRevisionFromMarkdown,
  isBehavioralSourcePath,
  nonBehavioralPathsFromDiffs,
  validateCurrentRepository,
  validateDocumentationFreshness
} from './lib/documentation-freshness.mjs'

const repositoryRoot = '/repository'
const evidenceRevision = '1234567890abcdef1234567890abcdef12345678'
const vestingDocument = {
  path: 'docs/features/vesting/README.md',
  content:
    '[Vesting view](../../../app/src/views/team/%5Bid%5D/VestingView.vue) and `contract/contracts/Vesting.sol:42`.'
}
const attestedVestingDocument = {
  ...vestingDocument,
  content: `${vestingDocument.content}\n\n**Implementation evidence reviewed against:** \`${evidenceRevision}\``
}

function git(repositoryRoot, args) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')))
  return execFileSync('git', args, {
    cwd: repositoryRoot,
    encoding: 'utf8',
    env: { ...env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: join(repositoryRoot, '.test-gitconfig') }
  }).trim()
}

function commit(repositoryRoot, message) {
  git(repositoryRoot, ['add', '.'])
  git(repositoryRoot, ['-c', 'user.name=Documentation Test', '-c', 'user.email=test@example.com', 'commit', '-m', message])
  return git(repositoryRoot, ['rev-parse', 'HEAD'])
}

test('discovers file evidence from Markdown links and inline code', () => {
  const [owner] = buildDocumentationOwners([vestingDocument], repositoryRoot)

  assert.deepEqual(owner.sourcePaths, [
    'app/src/views/team/[id]/VestingView.vue',
    'contract/contracts/Vesting.sol'
  ])
  assert.equal(owner.implementationEvidenceRevision, null)
})

test('reads a full implementation-evidence revision', () => {
  assert.equal(implementationEvidenceRevisionFromMarkdown(attestedVestingDocument.content), evidenceRevision)
})

test('requires an implementation-evidence revision for every documented owner', () => {
  const errors = validateDocumentationFreshness({
    changedPaths: ['app/src/views/team/[id]/VestingView.vue'],
    documents: [vestingDocument],
    repositoryRoot
  })

  assert.deepEqual(errors, [
    'app/src/views/team/[id]/VestingView.vue is owned by docs/features/vesting/README.md, which has no "Implementation evidence reviewed against" revision; review the current source and attest a reachable full commit SHA.'
  ])
})

test('rejects an invalid implementation-evidence revision', () => {
  const errors = validateDocumentationFreshness({
    changedPaths: ['app/src/views/team/[id]/VestingView.vue'],
    documents: [
      {
        ...vestingDocument,
        content: `${vestingDocument.content}\n\n**Implementation evidence reviewed against:** \`not-a-full-sha\``
      }
    ],
    repositoryRoot
  })

  assert.deepEqual(errors, [
    'app/src/views/team/[id]/VestingView.vue is owned by docs/features/vesting/README.md, which has an invalid "Implementation evidence reviewed against" revision; review the current source and attest a reachable full commit SHA.'
  ])
})

test('rejects an unreachable implementation-evidence revision', () => {
  const errors = validateDocumentationFreshness({
    changedPaths: ['app/src/views/team/[id]/VestingView.vue'],
    documents: [attestedVestingDocument],
    repositoryRoot,
    implementationEvidenceRevisionStatus: () => 'unreachable'
  })

  assert.deepEqual(errors, [
    `app/src/views/team/[id]/VestingView.vue is owned by docs/features/vesting/README.md, whose "Implementation evidence reviewed against" revision ${evidenceRevision} does not resolve to a reachable commit; review the current source and refresh the attestation.`
  ])
})

test('rejects an implementation-evidence revision that predates the changed source', () => {
  const errors = validateDocumentationFreshness({
    changedPaths: ['app/src/views/team/[id]/VestingView.vue'],
    documents: [attestedVestingDocument],
    repositoryRoot,
    implementationEvidenceRevisionStatus: () => 'stale'
  })

  assert.deepEqual(errors, [
    `app/src/views/team/[id]/VestingView.vue is owned by docs/features/vesting/README.md, whose "Implementation evidence reviewed against" revision ${evidenceRevision} predates the changed source; review the current source and refresh the attestation.`
  ])
})

test('accepts a changed source when its implementation evidence was reviewed against it', () => {
  const errors = validateDocumentationFreshness({
    changedPaths: ['app/src/views/team/[id]/VestingView.vue'],
    documents: [attestedVestingDocument],
    repositoryRoot,
    implementationEvidenceRevisionStatus: () => 'current'
  })

  assert.deepEqual(errors, [])
})

test('compares implementation evidence against the declared Git revision and current worktree', () => {
  const temporaryRepository = mkdtempSync(join(tmpdir(), 'documentation-freshness-'))
  const sourcePath = 'app/src/views/VestingView.vue'
  const documentPath = 'docs/features/vesting/README.md'

  try {
    git(temporaryRepository, ['init', '--initial-branch=main'])
    mkdirSync(join(temporaryRepository, 'app/src/views'), { recursive: true })
    writeFileSync(join(temporaryRepository, sourcePath), '<template>Initial</template>\n')
    const initialSourceRevision = commit(temporaryRepository, 'feat: ✨ add vesting evidence')

    mkdirSync(join(temporaryRepository, 'docs/features/vesting'), { recursive: true })
    writeFileSync(
      join(temporaryRepository, documentPath),
      `[Vesting view](../../../${sourcePath})\n\n**Implementation evidence reviewed against:** \`${initialSourceRevision}\`\n`
    )
    const documentationBase = commit(temporaryRepository, 'docs: 📝 add vesting evidence')

    writeFileSync(join(temporaryRepository, sourcePath), '<template>Current</template>\n')
    const currentSourceRevision = commit(temporaryRepository, 'feat: ✨ update vesting evidence')

    assert.deepEqual(validateCurrentRepository(temporaryRepository, documentationBase).errors, [
      `${sourcePath} is owned by ${documentPath}, whose "Implementation evidence reviewed against" revision ${initialSourceRevision} predates the changed source; review the current source and refresh the attestation.`
    ])

    writeFileSync(
      join(temporaryRepository, documentPath),
      `[Vesting view](../../../${sourcePath})\n\n**Implementation evidence reviewed against:** \`${currentSourceRevision}\`\n`
    )

    assert.deepEqual(validateCurrentRepository(temporaryRepository, documentationBase).errors, [])
  } finally {
    rmSync(temporaryRepository, { recursive: true, force: true })
  }
})

test('exempts Nuxt auto-import consumers after a separately committed pure component rename', () => {
  const temporaryRepository = mkdtempSync(join(tmpdir(), 'documentation-freshness-'))
  const componentPath = 'dashboard/app/components/AccountingDatePicker.vue'
  const renamedComponentPath = 'dashboard/app/components/DatePicker.vue'
  const consumerPath = 'dashboard/app/components/accounting/AccountingSummary.vue'
  const documentPath = 'docs/implementation/date-picker/README.md'

  try {
    git(temporaryRepository, ['init', '--initial-branch=main'])
    mkdirSync(join(temporaryRepository, 'dashboard/app/components/accounting'), { recursive: true })
    writeFileSync(join(temporaryRepository, componentPath), '<template>Initial</template>\n')
    writeFileSync(join(temporaryRepository, consumerPath), '<AccountingDatePicker />\n')
    commit(temporaryRepository, 'feat: ✨ add date picker')

    mkdirSync(join(temporaryRepository, 'docs/implementation/date-picker'), {
      recursive: true
    })
    writeFileSync(
      join(temporaryRepository, documentPath),
      '[Date picker](../../../dashboard/app/components/DatePicker.vue)\n'
    )
    const documentationBase = commit(temporaryRepository, 'docs: 📝 add date picker evidence')

    writeFileSync(
      join(temporaryRepository, componentPath),
      '<template>Updated picker behaviour</template>\n'
    )
    commit(temporaryRepository, 'refactor: ♻️ inline date picker state')

    git(temporaryRepository, ['mv', componentPath, renamedComponentPath])
    writeFileSync(join(temporaryRepository, consumerPath), '<DatePicker />\n')
    const renameRevision = commit(temporaryRepository, 'refactor: ♻️ align date picker name')

    writeFileSync(
      join(temporaryRepository, documentPath),
      `[Date picker](../../../${renamedComponentPath})\n\n**Implementation evidence reviewed against:** \`${renameRevision}\`\n`
    )

    assert.deepEqual(validateCurrentRepository(temporaryRepository, documentationBase).errors, [])
  } finally {
    rmSync(temporaryRepository, { recursive: true, force: true })
  }
})

test('rejects behavioral source paths without a documentation owner', () => {
  const errors = validateDocumentationFreshness({
    changedPaths: ['backend/src/controllers/newFeatureController.ts'],
    documents: [vestingDocument],
    repositoryRoot
  })

  assert.deepEqual(errors, [
    'backend/src/controllers/newFeatureController.ts has no canonical documentation owner; add it to the Implementation Evidence of the owning feature, contract, or implementation README.'
  ])
})

test('does not require documentation for test-only source changes', () => {
  assert.equal(isBehavioralSourcePath('app/src/views/__tests__/VestingView.spec.ts'), false)
})

test('does not treat co-located Markdown as behavioral source code', () => {
  assert.equal(isBehavioralSourcePath('app/src/queries/README.md'), false)
})

test('exempts pure relocations and their import-only consumers from documentation freshness', () => {
  const diffs = [
    `diff --git a/app/src/components/UserComponent.vue b/app/src/components/ui/UserComponent.vue
similarity index 100%
rename from app/src/components/UserComponent.vue
rename to app/src/components/ui/UserComponent.vue
diff --git a/app/src/components/TransactionRow.vue b/app/src/components/TransactionRow.vue
index 111111111..222222222 100644
--- a/app/src/components/TransactionRow.vue
+++ b/app/src/components/TransactionRow.vue
@@ -1 +1 @@
-import UserComponent from '@/components/UserComponent.vue'
+import UserComponent from '@/components/ui/UserComponent.vue'
diff --git a/app/src/components/NavBar.vue b/app/src/components/layout/NavBar.vue
similarity index 99%
rename from app/src/components/NavBar.vue
rename to app/src/components/layout/NavBar.vue
--- a/app/src/components/NavBar.vue
+++ b/app/src/components/layout/NavBar.vue
@@ -1 +1 @@
-<img src="../assets/Ethereum.png" />
+<img src="../../assets/Ethereum.png" />`
  ]

  assert.deepEqual(nonBehavioralPathsFromDiffs(diffs, repositoryRoot), [
    'app/src/components/TransactionRow.vue',
    'app/src/components/layout/NavBar.vue',
    'app/src/components/ui/UserComponent.vue'
  ])
})

test('exempts pure component renames and matching consumer identifiers', () => {
  const diffs = [
    `diff --git a/app/src/components/ui/UserComponent.vue b/app/src/components/ui/UserIdentity.vue
similarity index 100%
rename from app/src/components/ui/UserComponent.vue
rename to app/src/components/ui/UserIdentity.vue
diff --git a/app/src/components/TransactionRow.vue b/app/src/components/TransactionRow.vue
index 111111111..222222222 100644
--- a/app/src/components/TransactionRow.vue
+++ b/app/src/components/TransactionRow.vue
@@ -1,2 +1,2 @@
-import UserComponent from '@/components/ui/UserComponent.vue'
-<UserComponent :user="user" />
+import UserIdentity from '@/components/ui/UserIdentity.vue'
+<UserIdentity :user="user" />`
  ]

  assert.deepEqual(nonBehavioralPathsFromDiffs(diffs, repositoryRoot), [
    'app/src/components/TransactionRow.vue',
    'app/src/components/ui/UserIdentity.vue'
  ])
})

test('exempts pure Nuxt auto-import component renames and matching template tags', () => {
  const diffs = [
    `diff --git a/dashboard/app/components/AccountingDatePicker.vue b/dashboard/app/components/DatePicker.vue
similarity index 100%
rename from dashboard/app/components/AccountingDatePicker.vue
rename to dashboard/app/components/DatePicker.vue
diff --git a/dashboard/app/components/accounting/AccountingSummary.vue b/dashboard/app/components/accounting/AccountingSummary.vue
index 111111111..222222222 100644
--- a/dashboard/app/components/accounting/AccountingSummary.vue
+++ b/dashboard/app/components/accounting/AccountingSummary.vue
@@ -1 +1 @@
-<AccountingDatePicker v-model="asOf" />
+<DatePicker v-model="asOf" />`
  ]

  assert.deepEqual(nonBehavioralPathsFromDiffs(diffs, repositoryRoot), [
    'dashboard/app/components/DatePicker.vue',
    'dashboard/app/components/accounting/AccountingSummary.vue'
  ])
})

test('does not exempt a relocation that changes behaviour', () => {
  const diffs = [
    `diff --git a/app/src/components/UserComponent.vue b/app/src/components/ui/UserComponent.vue
similarity index 90%
rename from app/src/components/UserComponent.vue
rename to app/src/components/ui/UserComponent.vue
--- a/app/src/components/UserComponent.vue
+++ b/app/src/components/ui/UserComponent.vue
@@ -1 +1 @@
-const label = 'User'
+const label = 'Member'`
  ]

  assert.deepEqual(nonBehavioralPathsFromDiffs(diffs, repositoryRoot), [])
})

test('does not exempt a component rename that also changes behaviour', () => {
  const diffs = [
    `diff --git a/app/src/components/ui/UserComponent.vue b/app/src/components/ui/UserIdentity.vue
similarity index 90%
rename from app/src/components/ui/UserComponent.vue
rename to app/src/components/ui/UserIdentity.vue
--- a/app/src/components/ui/UserComponent.vue
+++ b/app/src/components/ui/UserIdentity.vue
@@ -1 +1 @@
-const label = 'User'
+const label = 'Member'`
  ]

  assert.deepEqual(nonBehavioralPathsFromDiffs(diffs, repositoryRoot), [])
})

test('normalizes encoded and titled evidence targets and ignores external or malformed references', () => {
  const ownerPath = 'docs/features/billing/Readme.md'
  const links = [
    '[invoice](<../../../app/src/views/Invoice%20View.vue>)',
    '[records](../../../backend/src/services/records.ts:12-19 "API reference")',
    '[external](https://example.invalid/backend/src/services/records.ts)',
    '[section](#records)',
    '[local anchor](<#records>)',
    '[invalid](../../../backend/src/services/%ZZ.ts)',
    '[outside](../../../../app/src/views/Financials.vue)',
    '`app/src/views/../local`'
  ]
  assert.deepEqual(sourcePathsFromMarkdown(links.join('\n'), ownerPath, repositoryRoot), [
    'app/src/views/Invoice View.vue',
    'backend/src/services/records.ts'
  ])
  assert.equal(canonicalDocumentName(ownerPath), 'Readme.md')
})

test('reads canonical owners in order and diagnoses staged sources against the common base', (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'freshness-documentation-'))
  t.after(() => rmSync(repo, { recursive: true, force: true }))
  git(repo, ['init', '--initial-branch=main', '--template='])
  const source = 'backend/src/services/pricing.ts'
  const owner = 'docs/features/prices/Readme.md'
  const technical = 'docs/implementation/prices/README.md'
  for (const directory of [
    'backend/src/services',
    'docs/features/prices',
    'docs/implementation/prices'
  ]) {
    mkdirSync(join(repo, directory), { recursive: true })
  }
  writeFileSync(join(repo, owner), 'Prices')
  writeFileSync(join(repo, technical), 'Implementation')
  writeFileSync(join(repo, 'docs/features/prices/evidence.md'), 'Supplement')
  const base = commit(repo, 'docs: 📝 describe price evidence')
  git(repo, ['update-ref', 'refs/remotes/origin/develop', base])
  assert.equal(documentationBaseCommit(repo, ' '), base)
  assert.deepEqual(
    readCanonicalDocuments(repo).map((doc) => doc.path),
    [owner, technical]
  )
  writeFileSync(join(repo, source), 'export const price = 10\n')
  git(repo, ['add', '--', source])
  const attest = (revision) =>
    writeFileSync(
      join(repo, owner),
      [
        '[Prices](../../../backend/src/services/pricing.ts)',
        '**Implementation evidence reviewed against:** `' + revision + '`'
      ].join('\n')
    )
  attest(base)
  assert.match(validateCurrentRepository(repo, ' ').errors[0], /predates the changed source/)
  attest('0'.repeat(40))
  assert.match(
    validateCurrentRepository(repo, ' ').errors[0],
    /does not resolve to a reachable commit/
  )
  const sibling = git(repo, [
    '-c',
    'user.name=Documentation Test',
    '-c',
    'user.email=test@example.invalid',
    'commit-tree',
    'HEAD^{tree}',
    '-m',
    'docs: 📝 snapshot an unrelated history'
  ])
  attest(sibling)
  assert.match(
    validateCurrentRepository(repo, ' ').errors[0],
    /does not resolve to a reachable commit/
  )
  const current = commit(repo, 'feat: ✨ implement price lookup')
  attest(current)
  assert.deepEqual(validateCurrentRepository(repo, ' ').errors, [])
  writeFileSync(join(repo, source), 'export const price = 11\n')
  git(repo, ['add', '--', source])
  assert.match(validateCurrentRepository(repo, ' ').errors[0], /predates the changed source/)
})

test('requires review when a diff changes import targets or adds another dependency', () => {
  const path = 'app/src/components/Orders.vue'
  const changed = (before, after) =>
    [
      'diff --git a/' + path + ' b/' + path,
      '--- a/' + path,
      '+++ b/' + path,
      '@@ -1 +1 @@',
      '-' + before,
      '+' + after
    ].join('\n')
  for (const [before, after] of [
    ["import('./Old.vue')", "import('./New.vue')"],
    ["import('./Old.vue')", "Promise.all([import('./Old.vue'), import('./New.vue')])"],
    ["import('../../../../Outside.vue')", "import('../Inside.vue')"]
  ]) {
    assert.deepEqual(nonBehavioralPathsFromDiffs([changed(before, after)], repositoryRoot), [])
  }
  assert.deepEqual(nonBehavioralPathsFromDiffs(['a non-diff input'], repositoryRoot), [])
})

test('requires review when a caller supplies attested evidence without a revision-status resolver', () => {
  const errors = validateDocumentationFreshness({
    changedPaths: ['contract/contracts/Vesting.sol'],
    documents: [attestedVestingDocument],
    repositoryRoot
  })
  assert.match(errors[0], /predates the changed source/)
})

test('exempts named imports of a relocated TypeScript module and keeps metadata-only changes in scope', () => {
  const old = 'app/src/queries/old.ts'
  const current = 'app/src/queries/current.ts'
  const view = 'app/src/views/Users.vue'
  const changed = [
    'diff --git a/' + old + ' b/' + current,
    'similarity index 100%', 'rename from ' + old, 'rename to ' + current,
    'diff --git a/' + view + ' b/' + view,
    '@@ -1 +1 @@',
    "-import { loadUsers } from '@/queries/old.ts'",
    "+import { loadUsers } from '@/queries/current.ts'",
    'diff --git a/app/src/views/Admin.vue b/app/src/views/Admin.vue',
    'old mode 100644', 'new mode 100755'
  ].join('\n')
  assert.deepEqual(nonBehavioralPathsFromDiffs([changed], repositoryRoot), [current, view])
})
