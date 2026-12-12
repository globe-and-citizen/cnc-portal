import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { createProject } from './project-fixture.mjs'
import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { validateUtilityBoundaries } from '../check-utility-boundaries.mjs'

describe('utility boundary guard', () => {
  it('accepts explicit, acyclic domain imports', () => {
    const violations = validateUtilityBoundaries(
      new Map([
        ['src/utils/format/address.ts', "export const formatAddress = () => ''"],
        [
          'src/utils/teams/navigation.ts',
          "import { formatAddress } from '@/utils/format/address'\nexport { formatAddress }"
        ],
        ['src/components/TeamCard.vue', "import { formatAddress } from '@/utils/format/address'"]
      ])
    )

    assert.deepEqual(violations, [])
  })

  it('rejects flat utilities, generic names, barrels, runtime dependencies, and browser I/O', () => {
    const violations = validateUtilityBoundaries(
      new Map([
        ['src/utils/generalUtil.ts', "import { useTeamStore } from '@/stores'\nwindow.open('/')"],
        ['src/components/TeamCard.vue', "import { formatAddress } from '@/utils'"]
      ])
    )

    assert.ok(violations.some((violation) => violation.includes('domain directory')))
    assert.ok(violations.some((violation) => violation.includes('*Util')))
    assert.ok(violations.some((violation) => violation.includes('@/stores')))
    assert.ok(violations.some((violation) => violation.includes('browser and HTTP I/O')))
    assert.ok(violations.some((violation) => violation.includes('global @/utils barrel')))
  })

  it('ignores browser globals inside template-literal text but not inside its interpolations', () => {
    const sample = 'export const sample = () => `document.body.appendChild(script)`'
    const interpolated = 'export const href = () => `${window.location.href}`'

    assert.deepEqual(validateUtilityBoundaries(new Map([['src/utils/docs/sample.ts', sample]])), [])
    assert.ok(
      validateUtilityBoundaries(new Map([['src/utils/docs/href.ts', interpolated]])).some(
        (violation) => violation.includes('browser and HTTP I/O')
      )
    )
  })

  it('rejects utility import cycles', () => {
    const violations = validateUtilityBoundaries(
      new Map([
        ['src/utils/teams/navigation.ts', "import '../transactions/history'"],
        ['src/utils/transactions/history.ts', "import '@/utils/teams/navigation'"]
      ])
    )

    assert.equal(violations.length, 1)
    assert.match(violations[0] ?? '', /utility import cycle/)
  })
})

it('follows runtime dynamic imports, aliases, extensions and directory indexes without following types', () => {
  const paths = new Map([
    [
      'src/utils/docs/field.ts',
      "export type { State } from '@/stores'; export { entry } from './fields'; import('axios')"
    ],
    ['src/utils/docs/fields/index.ts', "export { value } from '../widget.tsx'"],
    ['src/utils/docs/widget.tsx', "import '@/utils/docs/field.ts'"],
    ['src/utils/docs/tests/browser.ts', 'window.alert()'],
    ['src/utils/docs/browser.test.ts', 'localStorage.clear()'],
    ['src/utils/docs/example.txt', 'fetch(url)'],
    ['outside/utils/actual.ts', 'document.title']
  ])
  assert.deepEqual(validateUtilityBoundaries(paths), [
    'src/utils/docs/field.ts: utilities cannot depend on runtime boundary axios',
    'utility import cycle: src/utils/docs/field.ts -> src/utils/docs/fields/index.ts -> src/utils/docs/widget.tsx -> src/utils/docs/field.ts'
  ])
})

it('prints diagnostics and exit status for a temporary project, then accepts the corrected sources', async (t) => {
  const script = await readFile(new URL('../check-utility-boundaries.mjs', import.meta.url), 'utf8')
  const project = await createProject(t, {
    'scripts/check-utility-boundaries.mjs': script,
    'src/utils/format/number.ts': 'export const number = () => fetch(url)',
    'src/utils/format/number.spec.ts': 'window.alert()',
    'src/utils/format/example.md': 'import "axios"'
  })
  const run = () =>
    spawnSync(process.execPath, ['scripts/check-utility-boundaries.mjs'], {
      cwd: project.root,
      encoding: 'utf8'
    })
  const broken = run()
  assert.equal(broken.status, 1)
  assert.match(broken.stderr, /src\/utils\/format\/number\.ts: browser and HTTP I\/O/)
  await project.put('src/utils/format/number.ts', 'export const number = Number')
  const fixed = run()
  assert.equal(fixed.status, 0)
  assert.match(fixed.stdout, /Utility boundaries are valid/)
})

it('checks the application tree through the same executable used by the utility lint command', () => {
  const script = fileURLToPath(new URL('../check-utility-boundaries.mjs', import.meta.url))
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /Utility boundaries are valid/)
})
