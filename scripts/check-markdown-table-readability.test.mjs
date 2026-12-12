import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { formatWarning, inspectTables, selectAnnotations } from './check-markdown-table-readability.mjs'

const header = '| Item | Detail |\n| --- | --- |\n'

test('ignores long link destinations and fenced pseudo-tables', () => {
  const source =
    '```md\n' + header + `| A | ${'x'.repeat(300)} |\n` + '```\n\n' + header +
    `| A | [short](https://example.test/${'path/'.repeat(100)}) |\n`
  assert.deepEqual(inspectTables(source, 'guide.md'), [])
})

test('reports a long visible cell at its row, once for the table', () => {
  const source = header + `| A | ${'x'.repeat(121)} |\n| B | ${'y'.repeat(130)} |\n`
  assert.deepEqual(inspectTables(source, 'guide.md'), [
    { file: 'guide.md', tableLine: 1, flaggedRows: 2, line: 4, maxCell: 130, visible: 131, links: 0 },
  ])
})

test('detects long rows made from individually short cells', () => {
  const source = '| A | B | C |\n| --- | --- | --- |\n' +
    `| ${'a'.repeat(90)} | ${'b'.repeat(90)} | ${'c'.repeat(90)} |\n`
  assert.equal(inspectTables(source, 'guide.md')[0].visible, 270)
})

test('detects many links while keeping destinations out of visible width', () => {
  const links = Array.from({ length: 6 }, (_, index) => `[${index}](target-${index}.md)`).join(', ')
  const result = inspectTables(header + `| A | ${links} |\n`, 'guide.md')[0]
  assert.equal(result.links, 6)
  assert.ok(result.maxCell < 120)
})

test('parses escaped pipes and inline code without splitting a cell', () => {
  const source = header + '| `a|b` | a\\|b |\n'
  assert.deepEqual(inspectTables(source, 'guide.md'), [])
})

test('checks table headings as well as body cells', () => {
  const source = `| ${'x'.repeat(121)} | Detail |\n| --- | --- |\n| A | Short |\n`
  const result = inspectTables(source, 'guide.md')[0]
  assert.equal(result.line, 1)
  assert.equal(result.maxCell, 121)
})

test('spreads limited CI annotations across files by severity', () => {
  const findings = [
    { file: 'a.md', maxCell: 300, visible: 300, links: 0 },
    { file: 'a.md', maxCell: 290, visible: 290, links: 0 },
    { file: 'b.md', maxCell: 200, visible: 200, links: 0 },
  ]
  assert.deepEqual(selectAnnotations(findings, 2), [findings[0], findings[2]])
})

test('retains readable local paths and escapes annotation filenames', () => {
  const result = {
    file: 'docs/team,100%\r\nnotes.md', line: 6, tableLine: 3, flaggedRows: 2,
    visible: 201, maxCell: 135, links: 1,
  }
  const local = formatWarning(result)
  assert.ok(local.startsWith(result.file + ':6: warning: '))
  assert.ok(local.includes('Table starting at line 3 has 2 dense row(s)'))
  const github = formatWarning(result, true)
  assert.ok(github.startsWith('::warning file=docs/team%2C100%25%0D%0Anotes.md,line=6,title=Markdown table readability::'))
  assert.ok(github.endsWith(local.split(': warning: ')[1]))
})

test('ranks equal severity by file and uses leftover slots for additional findings', () => {
  const a = { file: 'a.md', maxCell: 200, visible: 200, links: 0 }
  const b = { ...a, file: 'b.md' }
  const smaller = { ...a, maxCell: 130, visible: 130 }
  assert.deepEqual(selectAnnotations([b, smaller, a], 3), [a, b, smaller])
  assert.deepEqual(selectAnnotations([a], 0), [])
})

test('scans tracked Markdown from the current repository and emits advisory CI annotations', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'readability-cli-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))
  )
  execFileSync('git', ['init', '--quiet', '--template='], { cwd, env })
  const dense = header + '| Name | ' + 'x'.repeat(150) + ' |\n'
  for (const [path, source] of Object.entries({
    'checks,table.md': dense,
    'notes.md': 'Nothing to review',
    'untracked.md': dense,
    'deleted.md': dense,
    'data.txt': dense
  }))
    writeFileSync(join(cwd, path), source)
  execFileSync('git', ['add', '--', 'checks,table.md', 'notes.md', 'deleted.md', 'data.txt'], {
    cwd,
    env
  })
  rmSync(join(cwd, 'deleted.md'))
  const script = fileURLToPath(new URL('./check-markdown-table-readability.mjs', import.meta.url))
  const run = (ci) =>
    execFileSync(process.execPath, [script], {
      cwd,
      encoding: 'utf8',
      env: { ...env, GITHUB_ACTIONS: String(ci) }
    })
  const local = run(false)
  assert.match(local, /checks,table\.md:3: warning:/)
  assert.match(local, /1 table\(s\) to review across 2 tracked files/)
  assert.doesNotMatch(local, /::warning|untracked|deleted|data\.txt/)
  assert.match(run(true), /::warning file=checks%2Ctable\.md,line=3,/)
})

test('retains the most severe row when a later row increases the visible width', () => {
  const rows = [130, 240, 140].map((length) => '| Item | ' + 'x'.repeat(length) + ' |').join('\n')
  const [finding] = inspectTables(header + rows, 'tables.md')
  assert.equal(finding.line, 4)
  assert.equal(finding.maxCell, 240)
  assert.equal(finding.flaggedRows, 3)
})
