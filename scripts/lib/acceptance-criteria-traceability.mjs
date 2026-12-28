import { posix } from 'node:path'
import ts from 'typescript'

const STORY_HEADING = /^(#{2,4}) (US-[A-Z0-9-]+):\s+/
const SECTION_HEADING = /^(#{3,5}) (.+)$/
const MARKDOWN_HEADING = /^(#{1,6}) /
const CRITERION = /^- \[([ xX])\] (?:`(AC-US-[A-Z0-9-]+-\d{2,})`\s+)?(.+)$/
const ACCEPTANCE_ID_REFERENCE = /\[(AC-US-[A-Z0-9-]+-\d{2,})\]/g
const TRACEABILITY_ID_REFERENCE = /\[((?:AC-)?US-[A-Z0-9-]+)\]/g

export const TEST_COVERAGE_LAYERS = ['frontend', 'backend', 'contract', 'dashboard', 'e2e', 'other']
export const E2E_COVERAGE_MODES = ['integrated', 'mocked', 'unclassified']
export const ACCEPTANCE_COVERAGE_LABELS = [
  'Integrated E2E',
  'Mocked browser',
  'Frontend',
  'Backend',
  'Contract',
  'Dashboard'
]
export const ACCEPTANCE_RESPONSIBILITY_LABELS = ['Frontend', 'Backend', 'Contract', 'Dashboard']
export const PROOF_OBLIGATIONS = {
  'Frontend rule': 'Frontend',
  'Backend rule': 'Backend',
  'Contract rule': 'Contract',
  'Dashboard rule': 'Dashboard',
  'Browser behavior': 'Mocked browser',
  'Integrated client journey': 'Integrated E2E',
  'Real API boundary': 'Integrated E2E',
  'Real chain boundary': 'Integrated E2E',
  'Real API and chain boundary': 'Integrated E2E',
  'Integrated dashboard journey': 'Integrated E2E',
  'Real dashboard/API boundary': 'Integrated E2E'
}

export function classifyE2eCoverageMode(document) {
  if (!/^(?:app|dashboard)\/(?:test|tests)\/e2e\//.test(document.path)) return null

  const integrated = document.content.includes('@integrated')
  const mocked = document.content.includes('@mocked') || document.content.includes('@browser')

  if (integrated && !mocked) return 'integrated'
  if (mocked && !integrated) return 'mocked'
  return 'unclassified'
}

export function parseAcceptanceCriteria(document) {
  const criteria = []
  let storyId = null
  let inAcceptanceCriteria = false
  let sectionDepth = 3

  for (const [index, line] of document.content.split('\n').entries()) {
    const story = line.match(STORY_HEADING)
    if (story) {
      storyId = story[2]
      sectionDepth = story[1].length + 1
      inAcceptanceCriteria = false
      continue
    }

    const heading = line.match(MARKDOWN_HEADING)
    if (heading && heading[1].length < sectionDepth) {
      storyId = null
      inAcceptanceCriteria = false
      continue
    }

    const section = line.match(SECTION_HEADING)
    if (section && section[1].length === sectionDepth) {
      inAcceptanceCriteria = storyId !== null && section[2] === 'Acceptance Criteria'
      continue
    }

    if (!storyId || !inAcceptanceCriteria) continue

    const criterion = line.match(CRITERION)
    if (criterion) {
      criteria.push({
        documentPath: document.path,
        line: index + 1,
        storyId,
        checked: criterion[1].toLowerCase() === 'x',
        id: criterion[2] ?? null,
        outcome: criterion[3]
      })
    }
  }

  return criteria
}

export function parseProofStrategies(document) {
  const strategies = []
  let inProofStrategyReference = false

  for (const [index, line] of document.content.split('\n').entries()) {
    if (line.startsWith('## ')) {
      inProofStrategyReference = line === '## Proof Strategy Reference'
      continue
    }

    if (!inProofStrategyReference || !line.startsWith('|')) continue

    const cells = line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim())
    if (cells.length !== 4) continue

    const id = cells[0].replaceAll('`', '')
    if (!/^PS-[A-Z0-9-]+$/.test(id)) continue

    strategies.push({
      documentPath: document.path,
      line: index + 1,
      id,
      obligation: cells[1],
      expected: cells[2],
      rationale: cells[3]
    })
  }

  return strategies
}

// The transitional registry uses the shared template's separate Strategies section.
// Existing Proof Strategy Reference rows retain their original interpretation.
export function parseComposableProofStrategies(document) {
  const strategies = []
  let inStrategies = false
  let header = null
  for (const [index, line] of document.content.split('\n').entries()) {
    if (line.startsWith('## ')) {
      inStrategies = line === '## Strategies'
      header = null
      continue
    }
    if (!inStrategies || !line.startsWith('|')) continue
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim())
    if (cells[0] === 'Strategy') {
      header = cells
      continue
    }
    const id = cells[0].replaceAll('`', '')
    if (!id.startsWith('PS-')) continue
    strategies.push({
      documentPath: document.path,
      line: index + 1,
      id,
      header,
      application: cells[1] ?? '',
      types: (cells[2] ?? '').split(/\s+and\s+/i).map((type) => type.trim()),
      meaning: cells[3] ?? '',
      columnCount: cells.length
    })
  }
  const vocabulary = parseApplicationTestTypes(document)
  for (const application of vocabulary.applications) {
    const types = application.types.map((type) => type.name)
    if (types.length > 12) continue
    // Each non-empty subset represents one possible cumulative strategy.
    for (let mask = 1; mask < 2 ** types.length; mask++) {
      const selected = types.filter((_, index) => mask & (1 << index))
      strategies.push({
        documentPath: document.path,
        line: application.line,
        id: `PS-${application.name}-${selected.join('-')}`,
        application: application.name,
        types: selected,
        meaning: selected
          .map((name) => application.types.find((type) => type.name === name).meaning)
          .join('; '),
        generated: true
      })
    }
  }
  return strategies
}

function parseApplicationTestTypes(document) {
  const applications = []
  let inVocabulary = false
  let current = null
  let order = null
  for (const [index, line] of document.content.split('\n').entries()) {
    if (line.startsWith('## ')) {
      inVocabulary = line === '## Applications and test types'
      current = null
      continue
    }
    if (!inVocabulary) continue
    const orderLine = line.match(/^Test type order:\s*(.+?)\.?\s*$/)
    if (orderLine) {
      order = [...orderLine[1].matchAll(/`([A-Z0-9]+)`/g)].map((match) => match[1])
      continue
    }
    const heading = line.match(/^### ([A-Z0-9]+)\s*$/)
    if (heading) {
      current = { name: heading[1], line: index + 1, types: [], header: null }
      applications.push(current)
      continue
    }
    if (!current || !line.startsWith('|')) continue
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim())
    if (cells[0] === 'Test type') {
      current.header = cells
      continue
    }
    const name = cells[0]?.replaceAll('`', '') ?? ''
    if (!/^:?-+:?$/.test(name)) {
      current.types.push({
        name,
        meaning: cells[1] ?? '',
        columnCount: cells.length,
        line: index + 1
      })
    }
  }
  return { applications, order }
}

export function parseAcceptanceCoverageRows(document, proofStrategyDocument = null) {
  const rows = []
  const boundaries = new Map()
  const legacyIds = new Set(
    proofStrategyDocument
      ? parseProofStrategies(proofStrategyDocument).map((entry) => entry.id)
      : []
  )
  const composableIds = new Set(
    proofStrategyDocument
      ? parseComposableProofStrategies(proofStrategyDocument).map((entry) => entry.id)
      : []
  )
  let storyId = null
  let inTestCoverage = false
  let sectionDepth = 3
  let coverageHeader = null
  let detailKey = null

  for (const [index, line] of document.content.split('\n').entries()) {
    if (detailKey && inTestCoverage && /^\s{2,}\S/.test(line)) {
      const values = boundaries.get(detailKey)
      values[values.length - 1] += ` ${line.trim()}`
      continue
    }
    detailKey = null
    const story = line.match(STORY_HEADING)
    if (story) {
      storyId = story[2]
      sectionDepth = story[1].length + 1
      inTestCoverage = false
      continue
    }

    const heading = line.match(MARKDOWN_HEADING)
    if (heading && heading[1].length < sectionDepth) {
      storyId = null
      inTestCoverage = false
      continue
    }

    const section = line.match(SECTION_HEADING)
    if (section && section[1].length === sectionDepth) {
      inTestCoverage = storyId !== null && section[2] === 'Test Coverage'
      coverageHeader = null
      continue
    }

    if (!storyId || !inTestCoverage) continue

    const detail = line.match(
      /^\s*[-*]\s+`(AC-US-[A-Z0-9-]+-\d{2,})`\s*\/\s*`(PS-[A-Z0-9-]+)`\s*:\s*(.+)$/
    )
    if (detail) {
      const key = `${storyId}|${detail[1]}|${detail[2]}`
      const values = boundaries.get(key) ?? []
      values.push(detail[3].trim())
      boundaries.set(key, values)
      detailKey = key
      continue
    }
    if (!line.startsWith('|')) continue

    const cells = line
      .split('|')
      .slice(1, -1)
      .map((cell) => cell.trim())
    if (cells[0] === 'Acceptance Criterion') {
      coverageHeader = cells
      continue
    }
    const id = cells[0].replaceAll('`', '')
    if (!/^AC-US-[A-Z0-9-]+-\d{2,}$/.test(id)) continue

    if (
      ![4, 5, 6].includes(cells.length) ||
      (coverageHeader && cells.length !== coverageHeader.length)
    ) {
      if (coverageHeader) {
        rows.push({
          documentPath: document.path,
          line: index + 1,
          storyId,
          id,
          schema: 'malformed'
        })
      }
      continue
    }

    if (cells.length === 5) {
      rows.push({
        documentPath: document.path,
        line: index + 1,
        storyId,
        id,
        schema: 'composable',
        header: coverageHeader,
        strategyId: cells[1].replaceAll('`', ''),
        boundary: cells[2],
        current: cells[3],
        status: cells[4]
      })
      continue
    }

    const responsibilityBased = cells.length === 6
    const strategyIds = cells.length === 4 ? cells[1].replaceAll('`', '').split(' + ') : []
    const strategyId =
      strategyIds.length && strategyIds.every((id) => /^PS-[A-Z0-9-]+$/.test(id))
        ? strategyIds[0]
        : null

    if (
      strategyId &&
      !strategyIds.some((id) => legacyIds.has(id)) &&
      (strategyIds.every((id) => composableIds.has(id)) ||
        /^(?:[A-Z0-9]+-[A-Z0-9]+|Not assessed|None identified|None verified)/.test(
          normalizeReviewedEvidence(cells[2])
        ))
    ) {
      rows.push({
        documentPath: document.path,
        line: index + 1,
        storyId,
        id,
        schema: 'composable',
        header: coverageHeader,
        strategyId,
        strategyIds,
        current: cells[2],
        status: cells[3]
      })
      continue
    }
    rows.push({
      documentPath: document.path,
      line: index + 1,
      storyId,
      id,
      strategyId,
      responsibilities: responsibilityBased ? cells[1] : null,
      expected: strategyId ? null : cells[responsibilityBased ? 2 : 1],
      rationale: responsibilityBased ? cells[3] : null,
      current: cells[strategyId ? 2 : responsibilityBased ? 4 : 2],
      status: cells[strategyId ? 3 : responsibilityBased ? 5 : 3]
    })
  }

  for (const row of rows) {
    if (row.schema !== 'composable' || row.boundary !== undefined) continue
    const details = boundaries.get(`${row.storyId}|${row.id}|${row.strategyId}`) ?? []
    row.boundary = details.length === 1 ? details[0] : ''
    row.duplicateBoundary = details.length > 1
  }
  return rows
}

export function validateSingleAssessmentRows(document, proofStrategyDocument) {
  const seen = new Set()
  const errors = []
  for (const row of parseAcceptanceCoverageRows(document, proofStrategyDocument)) {
    if (row.schema === 'malformed') continue
    if (seen.has(row.id)) {
      errors.push(`${document.path}:${row.line} must have only one assessment row for ${row.id}.`)
    }
    seen.add(row.id)
  }
  return errors
}

function tableRowsUnderHeading(document, heading) {
  const lines = document.content.split('\n')
  const start = lines.indexOf(`## ${heading}`)
  if (start === -1) return null
  const end = lines.findIndex((line, index) => index > start && line.startsWith('## '))
  return lines.slice(start + 1, end === -1 ? undefined : end).filter((line) => line.startsWith('|'))
}

function markdownTableCells(line) {
  return line
    .split('|')
    .slice(1, -1)
    .map((cell) => cell.trim())
}

function storyIdFromCell(cell = '') {
  return cell.replaceAll('`', '').replace(/^\[(US-[A-Z0-9-]+)\]\(#[^)]+\)$/, '$1')
}

function namedColumns(header, names) {
  const columns = new Map()
  for (const name of names) {
    const matches = header.flatMap((cell, index) =>
      cell.toLowerCase() === name.toLowerCase() ? [index] : []
    )
    if (matches.length !== 1) return null
    columns.set(name, matches[0])
  }
  return columns
}

export function canonicalCoverageGaps(ids) {
  const sorted = [...ids].sort(
    (left, right) => Number(left.split('-').at(-1)) - Number(right.split('-').at(-1))
  )
  const parts = []
  for (let index = 0; index < sorted.length;) {
    let end = index
    while (
      end + 1 < sorted.length &&
      Number(sorted[end + 1].split('-').at(-1)) === Number(sorted[end].split('-').at(-1)) + 1
    )
      end++
    if (end - index >= 2) parts.push(`\`${sorted[index]}\`–\`${sorted[end]}\``)
    else for (let current = index; current <= end; current++) parts.push(`\`${sorted[current]}\``)
    index = end + 1
  }
  return parts.length ? parts.join(', ') : '—'
}

export function summarizeStoryCoverage(criteria, rows, pendingWithoutRows = false) {
  const categories = { met: [], insufficient: [], missing: [], unverified: [], pending: [] }
  const statusNames = {
    '✅ Met': 'met',
    '⚠️ Insufficient': 'insufficient',
    '❌ Missing': 'missing',
    '🔎 Unverified': 'unverified',
    '📝 Pending': 'pending'
  }
  for (const criterion of criteria) {
    const assessments = rows.filter((row) => row.id === criterion.id)
    const names = assessments.map((row) => statusNames[row.status]).filter(Boolean)
    let category
    if (!assessments.length) category = pendingWithoutRows ? 'pending' : 'unverified'
    else if (names.length !== assessments.length) category = 'unverified'
    else if (names.includes('pending')) category = 'pending'
    else if (names.includes('insufficient')) category = 'insufficient'
    else if (names.includes('missing') && names.includes('met')) category = 'insufficient'
    else if (names.includes('missing')) category = 'missing'
    else if (names.includes('unverified') && names.includes('met')) category = 'insufficient'
    else if (names.includes('unverified')) category = 'unverified'
    else category = 'met'
    categories[category].push(criterion.id)
  }
  const total = criteria.length
  const icon =
    categories.met.length === total && total > 0
      ? '✅'
      : categories.insufficient.length
        ? '⚠️'
        : categories.missing.length
          ? '❌'
          : categories.unverified.length
            ? '🔎'
            : '📝'
  const parts = [`${icon} ${categories.met.length}/${total} met`]
  for (const name of ['insufficient', 'missing', 'unverified', 'pending']) {
    if (categories[name].length) parts.push(`${categories[name].length} ${name}`)
  }
  return { categories, target: parts.join(' · ') }
}

function validateProgressOverview(document, story, overview, criteria, rows, errors) {
  const owned = criteria.filter((criterion) => criterion.storyId === story.id)
  const assessments = rows.filter((row) => row.storyId === story.id)
  const pendingWithoutRows = story.status.includes('📝 Draft') && assessments.length === 0
  if (!owned.length) {
    if (!/pending/i.test(overview.target) || !/pending|undecided/i.test(overview.gaps))
      errors.push(
        `${document.path} must report the undefined criterion count and decision for ${story.id}.`
      )
    return
  }
  const { categories, target } = summarizeStoryCoverage(owned, assessments, pendingWithoutRows)
  if (overview.target !== target)
    errors.push(`${document.path} reports ${overview.target} for ${story.id}; expected ${target}.`)
  const expectedGaps = [...categories.insufficient, ...categories.missing]
  const parts = overview.gaps.split(';').map((part) => part.trim())
  if (expectedGaps.length) {
    const expected = canonicalCoverageGaps(expectedGaps)
    if (parts.shift() !== expected)
      errors.push(
        `${document.path} must list insufficient and missing criterion IDs for ${story.id}: ${expected}.`
      )
  }
  if (categories.unverified.length) {
    const label = `${categories.unverified.length} AC unverified`
    const part = parts.shift() ?? ''
    if (!part.startsWith(label))
      errors.push(`${document.path} must report ${label} separately for ${story.id}.`)
    const withoutRows = categories.unverified.filter(
      (id) => !assessments.some((row) => row.id === id)
    )
    if (withoutRows.some((id) => !part.includes(id)))
      errors.push(
        `${document.path} must identify unverified criteria without assessment rows for ${story.id}.`
      )
  }
  if (categories.pending.length) {
    const part = parts.shift() ?? ''
    if (!/pending|undecided/i.test(part) || !/decision|boundary|architecture|ownership/i.test(part))
      errors.push(
        `${document.path} must name the pending proof or product decision for ${story.id}.`
      )
    const namesAllPending =
      categories.pending.length === owned.length &&
      new RegExp(`(?:^|\\D)${categories.pending.length} AC\\b`).test(part)
    if (!namesAllPending && !categories.pending.every((id) => part.includes(id)))
      errors.push(
        `${document.path} must identify the pending criteria or their count for ${story.id}.`
      )
  }
  if (!expectedGaps.length && !categories.unverified.length && !categories.pending.length) {
    if (overview.gaps !== '—')
      errors.push(`${document.path} must report no coverage gaps for ${story.id}.`)
  } else if (parts.length) {
    errors.push(`${document.path} has unexpected coverage gap details for ${story.id}.`)
  }
}

function includesCoverageGap(text, id) {
  const prefix = id.slice(0, id.lastIndexOf('-'))
  const number = Number(id.slice(id.lastIndexOf('-') + 1))
  return text.split(',').some((item) => {
    const match = item
      .trim()
      .match(/^`?(AC-US-[A-Z0-9-]+)-(\d{2,})`?(?:–`?(AC-US-[A-Z0-9-]+)-(\d{2,})`?)?$/)
    return (
      match &&
      match[1] === prefix &&
      (!match[3] || match[3] === prefix) &&
      number >= Number(match[2]) &&
      number <= Number(match[4] ?? match[2])
    )
  })
}

function declaredCoverageGapIds(text, limit) {
  const ids = []
  const range = /^`?(AC-US-[A-Z0-9-]+)-(\d{2,})`?(?:–`?(AC-US-[A-Z0-9-]+)-(\d{2,})`?)?$/
  for (const part of text.split(',')) {
    const match = part.trim().match(range)
    if (!match) continue
    const start = Number(match[2])
    const end = match[4] ? Number(match[4]) : start
    if ((match[3] && match[3] !== match[1]) || end < start || end - start > limit) return null
    for (let number = start; number <= end; number++)
      ids.push(`${match[1]}-${String(number).padStart(2, '0')}`)
  }
  return ids
}

export function validateFeatureCoverageStructure(featureDocuments, proofStrategyDocument = null) {
  const errors = []

  for (const document of featureDocuments) {
    const storyMatches = [...document.content.matchAll(/^(#{2,4}) (US-[A-Z0-9-]+):/gm)]
    const storyIds = storyMatches
      .filter((match, index) => {
        const previous = storyMatches[index - 1]
        return !(previous && match[1].length === previous[1].length + 1 && previous[2] === match[2])
      })
      .map((match) => match[2])
    for (const heading of [
      'Status Overview',
      'Test Coverage Overview',
      'Proof Strategy Reference'
    ]) {
      const count = document.content.split('\n').filter((line) => line === `## ${heading}`).length
      if (count > 1) errors.push(`${document.path} repeats ${heading}; keep one canonical section.`)
      if (proofStrategyDocument && heading === 'Proof Strategy Reference' && count > 0) {
        errors.push(
          `${document.path} redefines proof strategies instead of using the shared registry.`
        )
      }
    }
    const statusLines = tableRowsUnderHeading(document, 'Status Overview')
    const overviewLines = tableRowsUnderHeading(document, 'Test Coverage Overview')
    const strategies = parseProofStrategies(document)
    const coverageRows = parseAcceptanceCoverageRows(document, proofStrategyDocument)

    if (
      proofStrategyDocument &&
      /^\|\s*`PS-[A-Z0-9-]+`\s*\|/m.test(document.content) &&
      strategies.length === 0
    ) {
      errors.push(
        `${document.path} contains a local proof-strategy definition instead of using the shared registry.`
      )
    }

    if (!statusLines) {
      errors.push(`${document.path} is missing Status Overview.`)
      continue
    }
    if (!overviewLines) {
      errors.push(`${document.path} is missing Test Coverage Overview.`)
      continue
    }

    const overviewHeader = markdownTableCells(overviewLines[0] ?? '')
    const overviewColumns = namedColumns(overviewHeader, [
      'User Story',
      'Main Journey',
      'Coverage Target',
      'Gaps'
    ])
    if (overviewHeader.length !== 4 || !overviewColumns) {
      errors.push(
        `${document.path} must use User Story, Main Journey, Coverage Target, and Gaps in its coverage overview.`
      )
    }

    const statusHeader = markdownTableCells(statusLines[0] ?? '')
    const statusColumns = namedColumns(statusHeader, ['User Story', 'Status'])
    if (!statusColumns) {
      errors.push(
        `${document.path} must have exactly one User Story and one Status column in Status Overview.`
      )
    }
    if (!statusColumns || !overviewColumns || overviewHeader.length !== 4) {
      continue
    }

    const statusRows = statusLines
      .map(markdownTableCells)
      .map((cells) => ({
        id: storyIdFromCell(cells[statusColumns.get('User Story')]),
        status: cells[statusColumns.get('Status')] ?? ''
      }))
      .filter((row) => /^US-[A-Z0-9-]+$/.test(row.id))
    const overviewRows = overviewLines
      .map(markdownTableCells)
      .map((cells) => ({
        id: storyIdFromCell(cells[overviewColumns.get('User Story')]),
        target: cells[overviewColumns.get('Coverage Target')] ?? '',
        gaps: cells[overviewColumns.get('Gaps')] ?? ''
      }))
      .filter((row) => /^US-[A-Z0-9-]+$/.test(row.id))
    const statusIds = statusRows.map((row) => row.id)
    const overviewIds = overviewRows.map((row) => row.id)
    const isReference = (row) => row.status.includes('🔗 Reference')
    const expectedOverviewIds = statusRows.filter((row) => !isReference(row)).map((row) => row.id)

    for (const row of statusRows) {
      if (!row.status) errors.push(`${document.path} is missing a status for ${row.id}.`)
    }

    if (storyIds.join('|') !== statusIds.join('|')) {
      errors.push(
        `${document.path} must list every detailed story once, in the same order as Status Overview.`
      )
    }
    if (expectedOverviewIds.join('|') !== overviewIds.join('|')) {
      errors.push(
        `${document.path} must list every owned story once, in status order, in Test Coverage Overview.`
      )
    }

    if (
      proofStrategyDocument &&
      parseApplicationTestTypes(proofStrategyDocument).applications.length
    ) {
      if (!repositoryLinks(document).includes(proofStrategyDocument.path))
        errors.push(`${document.path} must link to the shared proof-strategy registry.`)
      const criteria = parseAcceptanceCriteria(document)
      for (const story of statusRows.filter((row) => !isReference(row))) {
        const overview = overviewRows.find((row) => row.id === story.id)
        if (overview)
          validateProgressOverview(document, story, overview, criteria, coverageRows, errors)
      }
      continue
    }

    for (const overview of overviewRows) {
      if (!/^(?:(?:📝|🔎)\s*)?not assessed$/i.test(overview.target)) continue
      const storyCoverage = coverageRows.filter((row) => row.storyId === overview.id)
      if (!storyCoverage.some((row) => row.schema === 'composable')) continue
      const confirmedGaps = new Set(
        storyCoverage
          .filter(
            (row) =>
              row.status === '❌ Missing' ||
              (row.status === '⚠️ Insufficient' &&
                ['None verified', 'None identified'].includes(
                  normalizeReviewedEvidence(row.current)
                ))
          )
          .map((row) => row.id)
      )
      for (const id of confirmedGaps) {
        if (!includesCoverageGap(overview.gaps, id)) {
          errors.push(
            `${document.path} must retain the confirmed coverage gap for ${id} while coverage is not assessed.`
          )
        }
      }
      const declaredGaps = declaredCoverageGapIds(overview.gaps, storyCoverage.length)
      const possibleGaps = new Set(
        storyCoverage
          .filter((row) => ['❌ Missing', '⚠️ Insufficient'].includes(row.status))
          .map((row) => row.id)
      )
      if (!declaredGaps || declaredGaps.some((id) => !possibleGaps.has(id))) {
        errors.push(
          `${document.path} must not report unconfirmed coverage gaps for ${overview.id}.`
        )
      }
    }

    const assessableIds = statusRows
      .filter((row) => {
        if (isReference(row)) return false
        const overview = overviewRows.find((candidate) => candidate.id === row.id)
        const coverageTarget = overview?.target ?? ''
        if (/^(?:(?:📝|🔎)\s*)?not assessed$/i.test(coverageTarget)) {
          if (!overview?.gaps || overview.gaps === '—') {
            errors.push(
              `${document.path} cannot report no gaps for ${row.id} while coverage is not assessed.`
            )
          }
          return false
        }
        if (row.status.includes('📝 Draft') && /^(?:📝\s*)?draft$/i.test(coverageTarget)) {
          return false
        }
        return true
      })
      .map((row) => row.id)
    if (assessableIds.length > 0) {
      if (
        proofStrategyDocument &&
        !repositoryLinks(document).includes(proofStrategyDocument.path)
      ) {
        errors.push(`${document.path} must link to the shared proof-strategy registry.`)
      } else if (!proofStrategyDocument && strategies.length === 0) {
        errors.push(
          `${document.path} is missing Proof Strategy Reference for its assessable stories.`
        )
      }
    }
    for (const storyId of assessableIds) {
      const storyCoverage = coverageRows.filter((row) => row.storyId === storyId)
      if (storyCoverage.length === 0) {
        errors.push(`${document.path} is missing Test Coverage for ${storyId}.`)
        continue
      }
      if (
        storyCoverage.some((row) => row.status === '🔎 Unverified' || row.status === '📝 Pending')
      ) {
        errors.push(
          `${document.path} must report Not assessed for ${storyId} while required assertions are unverified.`
        )
        continue
      }

      const criterionCount = parseAcceptanceCriteria(document).filter(
        (criterion) => criterion.storyId === storyId
      ).length
      const obligationsByCriterion = new Map()
      for (const row of storyCoverage) {
        const obligations = obligationsByCriterion.get(row.id) ?? []
        obligations.push(row)
        obligationsByCriterion.set(row.id, obligations)
      }
      const metCount = [...obligationsByCriterion.values()].filter(
        (obligations) =>
          obligations.length > 0 && obligations.every((row) => row.status === '✅ Met')
      ).length
      const summary = overviewRows.find((row) => row.id === storyId)?.target ?? ''
      const ratio = summary.match(/(\d+)\/(\d+)/)
      if (!ratio || Number(ratio[1]) !== metCount || Number(ratio[2]) !== criterionCount) {
        errors.push(
          `${document.path} reports ${summary || 'no coverage target'} for ${storyId}; expected ${metCount}/${criterionCount}.`
        )
      }
      if (storyCoverage.every((row) => row.schema === 'composable')) {
        const expectedIcon = metCount === criterionCount ? '✅' : metCount === 0 ? '❌' : '⚠️'
        if (summary !== `${expectedIcon} ${metCount}/${criterionCount} met`) {
          errors.push(`${document.path} must use the shared coverage target format for ${storyId}.`)
        }
        const expectedGaps = [
          ...new Set(
            storyCoverage
              .filter((row) => ['❌ Missing', '⚠️ Insufficient'].includes(row.status))
              .map((row) => row.id)
          )
        ]
        const gapText = overviewRows.find((row) => row.id === storyId)?.gaps ?? ''
        if (gapText !== canonicalCoverageGaps(expectedGaps)) {
          errors.push(
            `${document.path} must list the confirmed composable coverage gaps for ${storyId}.`
          )
        }
      } else if (storyCoverage.some((row) => row.schema === 'composable')) {
        const gapText = overviewRows.find((row) => row.id === storyId)?.gaps ?? ''
        for (const [id, obligations] of obligationsByCriterion) {
          if (!obligations.every((row) => row.schema === 'composable')) continue
          const hasGap = obligations.some((row) =>
            ['❌ Missing', '⚠️ Insufficient'].includes(row.status)
          )
          if (includesCoverageGap(gapText, id) !== hasGap) {
            errors.push(
              `${document.path} must report the composable coverage gap consistently for ${id}.`
            )
          }
        }
      }
    }
  }

  return errors
}

export function acceptanceCriterionReferences(document) {
  const isBrowserFile = /^(?:app|dashboard)\/(?:test|tests)\/e2e\//.test(document.path)
  const modesById = new Map()
  for (const testCase of representativeCases(document)) {
    for (const id of testCase.ids) {
      const modes = modesById.get(id) ?? new Set()
      modes.add(testCase.mode)
      modesById.set(id, modes)
    }
  }
  return [...document.content.matchAll(ACCEPTANCE_ID_REFERENCE)].flatMap((match) => {
    const modes = isBrowserFile ? (modesById.get(match[1]) ?? new Set(['unclassified'])) : [null]
    return [...modes].map((composableMode) => ({
      documentPath: document.path,
      id: match[1],
      e2eMode: classifyE2eCoverageMode(document),
      composableAssociated: modesById.has(match[1]),
      ...(isBrowserFile ? { composableMode } : {})
    }))
  })
}

export function singleIdCoverageComments(document) {
  const comments = []

  for (const match of document.content.matchAll(/\/\*\*[\s\S]*?\*\//g)) {
    if (!/\bCovers\s*:/.test(match[0])) continue

    const ids = [
      ...new Set([...match[0].matchAll(TRACEABILITY_ID_REFERENCE)].map((reference) => reference[1]))
    ]
    if (ids.length !== 1) continue

    comments.push({
      documentPath: document.path,
      line: document.content.slice(0, match.index).split('\n').length,
      id: ids[0]
    })
  }

  return comments
}

export function classifyTestCoverageLayer(documentPath) {
  if (/^app\/test\/e2e\//.test(documentPath)) return 'e2e'
  if (/^app\//.test(documentPath)) return 'frontend'
  if (/^backend\//.test(documentPath)) return 'backend'
  if (/^contract\//.test(documentPath)) return 'contract'
  if (/^dashboard\//.test(documentPath)) return 'dashboard'
  return 'other'
}

// Matches the include glob in backend/vitest.e2e.config.ts. This identifies a
// configured suite, not whether its dependencies or assertions prove an E2E boundary.
export function isBackendE2eSuitePath(documentPath) {
  return /^backend\/(?:.*\/)?[^/]+\.e2e-(?:test|spec)\.(?:js|mjs|cjs|ts|mts|cts|jsx|tsx)$/.test(
    documentPath
  )
}

// Reserved convention for future autonomous contract E2E suites. A path alone
// does not prove the chain boundaries or assertions; these require human review.
export function isContractE2eSuitePath(documentPath) {
  return /^contract\/test\/e2e\/(?:.*\/)?[^/]+\.(?:test|spec|e2e-test|e2e-spec)\.(?:js|mjs|cjs|ts|mts|cts|jsx|tsx)$/.test(
    documentPath
  )
}

export function countStaticTestDeclarations(document) {
  const directTests =
    document.content.match(/\b(?:it|test)(?:\.(?:only|skip|todo|fixme))?\s*\(/g) ?? []
  const parameterizedTests = document.content.match(/\b(?:it|test)\.each\s*\(/g) ?? []
  return directTests.length + parameterizedTests.length
}

function baseTestCallName(expression) {
  if (ts.isIdentifier(expression) && ['it', 'test'].includes(expression.text))
    return expression.text
  if (
    ts.isPropertyAccessExpression(expression) &&
    ts.isIdentifier(expression.expression) &&
    ['it', 'test'].includes(expression.expression.text) &&
    ['only', 'skip', 'todo', 'fixme'].includes(expression.name.text)
  ) {
    return expression.expression.text
  }
  return null
}

function isParameterizedTestFactory(expression) {
  const factory = ts.isCallExpression(expression)
    ? expression.expression
    : ts.isTaggedTemplateExpression(expression)
      ? expression.tag
      : expression
  return (
    (ts.isPropertyAccessExpression(factory) || ts.isPropertyAccessChain(factory)) &&
    factory.name.text === 'each' &&
    ts.isIdentifier(factory.expression) &&
    ['it', 'test'].includes(factory.expression.text)
  )
}

function staticTitle(argument) {
  if (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument))
    return argument.text
  return null
}

export function extractStaticTestTitles(document) {
  const source = ts.createSourceFile(
    document.path,
    document.content,
    ts.ScriptTarget.Latest,
    true,
    document.path.endsWith('.tsx') || document.path.endsWith('.jsx')
      ? ts.ScriptKind.TSX
      : ts.ScriptKind.TS
  )
  const titles = []

  function visit(node) {
    if (ts.isCallExpression(node) && node.arguments.length > 0) {
      const directTest = baseTestCallName(node.expression)
      const parameterizedTest =
        ts.isCallExpression(node.expression) || ts.isTaggedTemplateExpression(node.expression)
          ? isParameterizedTestFactory(node.expression)
          : false

      if (directTest || parameterizedTest) {
        const title = staticTitle(node.arguments[0])
        if (title) titles.push(title)
      }
    }
    ts.forEachChild(node, visit)
  }

  visit(source)
  return titles
}

function repositoryLinks(document) {
  const links = new Set()

  for (const match of document.content.matchAll(/!?\[[^\]]*]\(([^)]+)\)/g)) {
    let reference = match[1].trim()
    if (!reference || /^(?:[A-Za-z][A-Za-z0-9+.-]*:|#)/.test(reference)) continue

    if (reference.startsWith('<') && reference.endsWith('>')) {
      reference = reference.slice(1, -1)
    } else {
      reference = reference.split(/\s+['"]/)[0]
    }

    reference = reference.split('#', 1)[0]
    if (!reference) continue

    try {
      const target = posix.normalize(
        posix.join(posix.dirname(document.path), decodeURIComponent(reference))
      )
      if (target && !target.startsWith('../') && !target.startsWith('/')) {
        links.add(target.replace(/\/$/, ''))
      }
    } catch {
      // Other documentation checks report malformed Markdown references.
    }
  }

  return [...links]
}

function canonicalFeatureOwners(documentPath, featureDocuments) {
  return featureDocuments
    .filter((document) =>
      repositoryLinks(document).some(
        (evidencePath) =>
          documentPath === evidencePath || documentPath.startsWith(`${evidencePath}/`)
      )
    )
    .map((document) => document.path)
}

export function summarizeTestFileInventory(
  criteria,
  testDocuments,
  featureDocuments = [],
  technicalDocuments = []
) {
  const criterionIds = new Set(criteria.map((criterion) => criterion.id))
  const criterionOwnerById = new Map(
    criteria.map((criterion) => [
      criterion.id,
      { documentPath: criterion.documentPath, storyId: criterion.storyId }
    ])
  )
  const storyOwnerById = new Map(
    criteria.map((criterion) => [criterion.storyId, criterion.documentPath])
  )

  return testDocuments.flatMap((document) => {
    const declarations = countStaticTestDeclarations(document)
    if (declarations === 0) return []

    const acceptanceIds = [
      ...new Set(
        acceptanceCriterionReferences(document)
          .map((reference) => reference.id)
          .filter((id) => criterionIds.has(id))
      )
    ]
    const storyIds = new Set(acceptanceIds.map((id) => criterionOwnerById.get(id).storyId))

    for (const storyId of storyOwnerById.keys()) {
      if (document.content.includes(storyId)) storyIds.add(storyId)
    }

    const markerFeatureDocuments = [...storyIds]
      .map((storyId) => storyOwnerById.get(storyId))
      .filter(Boolean)
    const evidenceFeatureDocuments = canonicalFeatureOwners(document.path, featureDocuments)
    const technicalOwners = canonicalFeatureOwners(document.path, technicalDocuments)
    const ownedFeatureDocuments = [
      ...new Set([...markerFeatureDocuments, ...evidenceFeatureDocuments])
    ].sort()
    const mappingSources = []
    if (markerFeatureDocuments.length > 0) mappingSources.push('US/AC marker')
    if (evidenceFeatureDocuments.length > 0) mappingSources.push('canonical evidence')
    if (technicalOwners.length > 0) mappingSources.push('technical evidence')

    return [
      {
        path: document.path,
        layer: classifyTestCoverageLayer(document.path),
        e2eMode: classifyE2eCoverageMode(document),
        declarations,
        titles: extractStaticTestTitles(document),
        acceptanceIds,
        storyIds: [...storyIds].sort(),
        featureDocuments: ownedFeatureDocuments,
        technicalDocuments: technicalOwners.sort(),
        mappingSources
      }
    ]
  })
}

export function summarizeAcceptanceCriterionCoverage(criteria, references) {
  const referencesById = new Map()
  const e2eReferencesById = new Map()

  for (const reference of references) {
    const layer = classifyTestCoverageLayer(reference.documentPath)
    const layers = referencesById.get(reference.id) ?? new Map()
    const paths = layers.get(layer) ?? new Set()
    paths.add(reference.documentPath)
    layers.set(layer, paths)
    referencesById.set(reference.id, layers)

    if (layer === 'e2e') {
      const modes = e2eReferencesById.get(reference.id) ?? new Map()
      const mode = E2E_COVERAGE_MODES.includes(reference.e2eMode)
        ? reference.e2eMode
        : 'unclassified'
      const modePaths = modes.get(mode) ?? new Set()
      modePaths.add(reference.documentPath)
      modes.set(mode, modePaths)
      e2eReferencesById.set(reference.id, modes)
    }
  }

  return criteria.map((criterion) => {
    const referencesForCriterion = referencesById.get(criterion.id) ?? new Map()
    const layers = Object.fromEntries(
      TEST_COVERAGE_LAYERS.map((layer) => [layer, [...(referencesForCriterion.get(layer) ?? [])]])
    )
    const e2eReferencesForCriterion = e2eReferencesById.get(criterion.id) ?? new Map()
    const e2eModes = Object.fromEntries(
      E2E_COVERAGE_MODES.map((mode) => [mode, [...(e2eReferencesForCriterion.get(mode) ?? [])]])
    )

    return { ...criterion, layers, e2eModes }
  })
}

export function acceptanceCoverageLabels(criterion) {
  const labels = []
  if (criterion.e2eModes.integrated.length > 0) labels.push('Integrated E2E')
  if (criterion.e2eModes.mocked.length > 0) labels.push('Mocked browser')
  if (criterion.layers.frontend.length > 0) labels.push('Frontend')
  if (criterion.layers.backend.length > 0) labels.push('Backend')
  if (criterion.layers.contract.length > 0) labels.push('Contract')
  if (criterion.layers.dashboard.length > 0) labels.push('Dashboard')
  if (criterion.e2eModes.unclassified.length > 0) labels.push('Unclassified E2E')
  if (criterion.layers.other.length > 0) labels.push('Other')
  return labels
}

function validateProofStrategyDefinitions(strategies, errors) {
  const strategiesById = new Map()
  for (const strategy of strategies) {
    const location = `${strategy.documentPath}:${strategy.line}`
    if (strategiesById.has(strategy.id)) {
      errors.push(`${location} duplicates proof strategy ${strategy.id}.`)
      continue
    }
    strategiesById.set(strategy.id, strategy)

    if (!Object.hasOwn(PROOF_OBLIGATIONS, strategy.obligation)) {
      errors.push(
        `${location} uses unsupported proof obligation ${strategy.obligation} for ${strategy.id}.`
      )
    } else if (strategy.expected !== PROOF_OBLIGATIONS[strategy.obligation]) {
      errors.push(
        `${location} requires ${strategy.expected} for ${strategy.id}; ${strategy.obligation} requires ${PROOF_OBLIGATIONS[strategy.obligation]}.`
      )
    }

    const expectedLabels = strategy.expected.split(' + ').map((label) => label.trim())
    const invalidExpected = expectedLabels.filter(
      (label) => !ACCEPTANCE_COVERAGE_LABELS.includes(label)
    )
    if (invalidExpected.length > 0) {
      errors.push(
        `${location} uses unsupported required evidence ${invalidExpected.join(', ')} for ${strategy.id}.`
      )
    }

    if (!strategy.rationale) {
      errors.push(`${location} is missing a proof rationale for ${strategy.id}.`)
    }
  }
  return strategiesById
}

function validateComposableStrategies(document, legacyStrategies, errors) {
  const strategies = new Map()
  const signatures = new Set()
  const ordering = new Map()
  if (!document) return strategies
  const vocabulary = parseApplicationTestTypes(document)
  if (vocabulary.applications.length > 0) {
    if (!vocabulary.order?.length || new Set(vocabulary.order).size !== vocabulary.order.length) {
      errors.push(`${document.path} must declare a unique project test type order.`)
    }
    const seen = new Set()
    for (const application of vocabulary.applications) {
      const location = `${document.path}:${application.line}`
      const types = application.types.map((type) => type.name)
      if (seen.has(application.name))
        errors.push(`${location} duplicates application ${application.name}.`)
      seen.add(application.name)
      if (
        application.header?.join('|') !== 'Test type|Meaning' ||
        !types.length ||
        types.length > 12 ||
        new Set(types).size !== types.length ||
        application.types.some(
          (type) => !/^[A-Z0-9]+$/.test(type.name) || !type.meaning || type.columnCount !== 2
        )
      ) {
        errors.push(`${location} has an invalid application test-type table.`)
      }
      const indices = types.map((type) => vocabulary.order?.indexOf(type) ?? -1)
      if (
        indices.some((index) => index < 0) ||
        indices.some((index, i) => i > 0 && index <= indices[i - 1])
      ) {
        errors.push(`${location} conflicts with the project's composable test-type order.`)
      }
    }
  }
  for (const strategy of parseComposableProofStrategies(document)) {
    const location = `${strategy.documentPath}:${strategy.line}`
    const tokens = strategy.id.split('-')
    const application = tokens[1]
    const types = tokens.slice(2)
    if (
      tokens[0] !== 'PS' ||
      (!strategy.generated && strategy.columnCount !== 4) ||
      !/^[A-Z0-9]+$/.test(application ?? '') ||
      types.length === 0 ||
      types.some((type) => !/^[A-Z0-9]+$/.test(type)) ||
      new Set(types).size !== types.length ||
      (!strategy.generated &&
        strategy.header?.join('|') !== 'Strategy|Application|Required Test Types|Meaning') ||
      strategy.application.toUpperCase() !== application ||
      strategy.types.join('|') !== types.join('|') ||
      !strategy.meaning
    ) {
      errors.push(`${location} has an invalid composable proof strategy ${strategy.id}.`)
      continue
    }
    if (strategies.has(strategy.id) || legacyStrategies?.has(strategy.id)) {
      errors.push(`${location} duplicates proof strategy ${strategy.id}.`)
      continue
    }
    const signature = `${application}:${[...types].sort().join('|')}`
    if (signatures.has(signature)) {
      errors.push(
        `${location} duplicates a composable strategy with a different type order: ${strategy.id}.`
      )
      continue
    }
    const candidateOrdering = new Map([...ordering].map(([key, values]) => [key, new Set(values)]))
    for (let i = 0; i < types.length; i++) {
      const after = candidateOrdering.get(types[i]) ?? new Set()
      for (const type of types.slice(i + 1)) after.add(type)
      candidateOrdering.set(types[i], after)
    }
    const hasCycle = (node, visiting = new Set(), visited = new Set()) => {
      if (visiting.has(node)) return true
      if (visited.has(node)) return false
      visiting.add(node)
      for (const next of candidateOrdering.get(node) ?? []) {
        if (hasCycle(next, visiting, visited)) return true
      }
      visiting.delete(node)
      visited.add(node)
      return false
    }
    if ([...candidateOrdering.keys()].some((type) => hasCycle(type))) {
      errors.push(
        `${location} conflicts with the project's composable test-type order: ${strategy.id}.`
      )
      continue
    }
    ordering.clear()
    for (const [type, after] of candidateOrdering) ordering.set(type, after)
    signatures.add(signature)
    strategies.set(strategy.id, { ...strategy, types })
  }
  return strategies
}

function representativeCases(document) {
  const source = ts.createSourceFile(document.path, document.content, ts.ScriptTarget.Latest, true)
  const cases = []
  const staticTagConstants = new Map()
  for (const statement of source.statements) {
    if (
      !ts.isVariableStatement(statement) ||
      !(statement.declarationList.flags & ts.NodeFlags.Const)
    )
      continue
    for (const declaration of statement.declarationList.declarations) {
      if (
        ts.isIdentifier(declaration.name) &&
        declaration.initializer &&
        ts.isArrayLiteralExpression(declaration.initializer)
      ) {
        const values = declaration.initializer.elements
        if (values.every((value) => ts.isStringLiteral(value))) {
          staticTagConstants.set(
            declaration.name.text,
            values.map((value) => value.text)
          )
        }
      }
    }
  }
  // A top-level `const` binding can still be shadowed or its array mutated.
  // Accept it only when every other occurrence is a direct `tag: NAME` use;
  // any other reference requires semantic scope/alias analysis and must fail closed.
  function inspectTagUses(node) {
    if (ts.isIdentifier(node) && staticTagConstants.has(node.text)) {
      const parent = node.parent
      const isDeclaration =
        ts.isVariableDeclaration(parent) &&
        parent.name === node &&
        parent.parent.parent.parent === source
      const isTag =
        ts.isPropertyAssignment(parent) &&
        parent.initializer === node &&
        parent.name.getText(source) === 'tag'
      if (!isDeclaration && !isTag) staticTagConstants.delete(node.text)
    }
    ts.forEachChild(node, inspectTagUses)
  }
  inspectTagUses(source)
  function describeCall(expression) {
    if (ts.isIdentifier(expression)) return expression.text === 'describe'
    if (ts.isCallExpression(expression)) return describeCall(expression.expression)
    if (!ts.isPropertyAccessExpression(expression)) return false
    if (expression.name.text === 'describe')
      return ts.isIdentifier(expression.expression) && expression.expression.text === 'test'
    return describeCall(expression.expression)
  }
  function isTestApi(expression) {
    if (ts.isIdentifier(expression)) return ['test', 'it', 'describe'].includes(expression.text)
    if (ts.isPropertyAccessExpression(expression)) return isTestApi(expression.expression)
    if (ts.isCallExpression(expression)) return isTestApi(expression.expression)
    return false
  }
  function skipped(expression) {
    if (ts.isPropertyAccessExpression(expression)) {
      return (
        (expression.expression.kind === ts.SyntaxKind.ThisKeyword &&
          expression.name.text === 'skip') ||
        (['skip', 'skipIf', 'runIf', 'todo', 'fixme'].includes(expression.name.text) &&
          isTestApi(expression.expression)) ||
        skipped(expression.expression)
      )
    }
    if (ts.isCallExpression(expression)) return skipped(expression.expression)
    return false
  }
  function hasSkippingHook(statements) {
    return statements.some((statement) => {
      if (!ts.isExpressionStatement(statement) || !ts.isCallExpression(statement.expression))
        return false
      const call = statement.expression
      const callee = call.expression
      const hook = ts.isIdentifier(callee)
        ? ['before', 'beforeEach'].includes(callee.text)
        : ts.isPropertyAccessExpression(callee) &&
          isTestApi(callee.expression) &&
          ['beforeAll', 'beforeEach'].includes(callee.name.text)
      if (!hook) return false
      let found = false
      function inspect(node) {
        if (ts.isCallExpression(node) && skipped(node.expression)) found = true
        ts.forEachChild(node, inspect)
      }
      for (const argument of call.arguments) inspect(argument)
      return found
    })
  }
  function declaredModes(node) {
    const modes = []
    for (const argument of node.arguments) {
      if (!ts.isObjectLiteralExpression(argument)) continue
      for (const property of argument.properties) {
        if (!ts.isPropertyAssignment(property) || property.name.getText(source) !== 'tag') continue
        let values
        if (ts.isArrayLiteralExpression(property.initializer)) {
          if (!property.initializer.elements.every(ts.isStringLiteral)) {
            modes.push('@unknown')
            continue
          }
          values = property.initializer.elements.map((value) => value.text)
        } else if (ts.isStringLiteral(property.initializer)) {
          values = [property.initializer.text]
        } else if (ts.isIdentifier(property.initializer)) {
          values = staticTagConstants.get(property.initializer.text)
        }
        if (!values) {
          modes.push('@unknown')
          continue
        }
        for (const value of values) {
          if (['@integrated', '@mocked', '@browser'].includes(value)) modes.push(value)
        }
      }
    }
    return modes
  }
  function visit(node, inheritedModes = [], inheritedSkip = false, inheritedIds = new Set()) {
    let modes = inheritedModes
    let skip = inheritedSkip || (ts.isSourceFile(node) && hasSkippingHook(node.statements))
    let suiteIds = inheritedIds
    if (ts.isCallExpression(node) && node.arguments.length > 0) {
      const direct = baseTestCallName(node.expression)
      const parameterized =
        ts.isCallExpression(node.expression) || ts.isTaggedTemplateExpression(node.expression)
          ? isParameterizedTestFactory(node.expression)
          : false
      const isSuite = describeCall(node.expression)
      if (direct || parameterized || isSuite) {
        modes = [...inheritedModes, ...declaredModes(node)]
        skip = skip || skipped(node.expression)
      }
      if (isSuite) {
        const suiteBody = node.arguments.find(
          (argument) => ts.isArrowFunction(argument) || ts.isFunctionExpression(argument)
        )
        if (suiteBody && ts.isBlock(suiteBody.body) && hasSkippingHook(suiteBody.body.statements))
          skip = true
        const suiteTitle = staticTitle(node.arguments[0])
        if (suiteTitle) {
          suiteIds = new Set([
            ...inheritedIds,
            ...[...suiteTitle.matchAll(ACCEPTANCE_ID_REFERENCE)].map((match) => match[1])
          ])
        }
      }
      const title = (direct || parameterized) && staticTitle(node.arguments[0])
      const body = node.arguments.find(
        (argument) => ts.isArrowFunction(argument) || ts.isFunctionExpression(argument)
      )
      let bodySkips = false
      function inspectBody(child) {
        if (ts.isCallExpression(child) && skipped(child.expression)) bodySkips = true
        ts.forEachChild(child, inspectBody)
      }
      if (body) inspectBody(body.body)
      const hasBody =
        body && !bodySkips && (!ts.isBlock(body.body) || body.body.statements.length > 0)
      if (title && hasBody && !skip) {
        const ids = new Set([
          ...suiteIds,
          ...[...title.matchAll(ACCEPTANCE_ID_REFERENCE)].map((match) => match[1])
        ])
        const preceding = document.content.slice(0, node.getStart(source))
        const comment = preceding.match(/\/\*\*(?:(?!\/\*|\*\/)[\s\S])*\*\/\s*$/)?.[0]
        if (comment && /\bCovers\s*:/.test(comment)) {
          const covered = [...comment.matchAll(ACCEPTANCE_ID_REFERENCE)].map((match) => match[1])
          if (new Set(covered).size >= 2) for (const id of covered) ids.add(id)
        }
        const mode =
          modes.includes('@integrated') && !modes.includes('@mocked') && !modes.includes('@unknown')
            ? 'integrated'
            : (modes.includes('@mocked') || modes.includes('@browser')) &&
                !modes.includes('@integrated') &&
                !modes.includes('@unknown')
              ? 'mocked'
              : 'unclassified'
        cases.push({
          title,
          ids,
          mode,
          line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
        })
      }
    }
    ts.forEachChild(node, (child) => visit(child, modes, skip, suiteIds))
  }
  visit(source)
  return cases
}

// The summary is an inventory of direct AC references, not proof that assertions
// establish the criterion, that a suite passed, or that a person accepted it.
export function summarizeComposableEvidence(id, references, proofStrategyDocument) {
  const vocabulary = parseApplicationTestTypes(proofStrategyDocument)
  const allowed = new Map(
    vocabulary.applications.map((app) => [app.name, new Set(app.types.map((type) => type.name))])
  )
  const order = vocabulary.order ?? []
  const byApplication = new Map()
  let unknown = false
  for (const reference of references.filter((entry) => entry.id === id)) {
    if (reference.composableAssociated === false) {
      unknown = true
      continue
    }
    const layer = classifyTestCoverageLayer(reference.documentPath)
    let application = layer.toUpperCase()
    let type = 'UNIT'
    if (isBackendE2eSuitePath(reference.documentPath)) {
      application = 'BACKEND'
      type = 'E2E'
    } else if (isContractE2eSuitePath(reference.documentPath)) {
      application = 'CONTRACT'
      type = 'E2E'
    } else if (/^(?:app|dashboard)\/(?:test|tests)\/e2e\//.test(reference.documentPath)) {
      application = layer === 'e2e' ? 'FRONTEND' : layer.toUpperCase()
      const mode = reference.composableMode ?? reference.e2eMode
      type = mode === 'integrated' ? 'E2E' : mode === 'mocked' ? 'BROWSER' : null
    }
    if (!type || !allowed.get(application)?.has(type)) {
      unknown = true
      continue
    }
    const types = byApplication.get(application) ?? new Set()
    types.add(type)
    byApplication.set(application, types)
  }
  if (unknown) return { value: 'Not assessed', unknown: true }
  if (!byApplication.size) return { value: 'None identified', unknown: false }
  const applications = ['FRONTEND', 'BACKEND', 'CONTRACT', 'DASHBOARD']
  const value = applications
    .filter((app) => byApplication.has(app))
    .map((app) => {
      const types = order.filter((type) => byApplication.get(app).has(type))
      return `${app}-${types.join('-')}`
    })
    .join(' + ')
  return { value, unknown: false }
}

// Current Evidence is a human-reviewed declaration, never an automatically
// promoted inventory. Static candidates are necessary but cannot prove quality.
function normalizeReviewedEvidence(value) {
  const unwrap = (text) => {
    const match = text.match(/^`([^`]+)`$/)
    return match ? match[1] : text
  }
  return unwrap(value.trim()).split(' + ').map(unwrap).join(' + ')
}

function validateReviewedEvidence(row, usableReferences, proofStrategyDocument, errors) {
  const location = `${row.documentPath}:${row.line}`
  const current = normalizeReviewedEvidence(row.current)
  if (['Not assessed', 'None identified', 'None verified'].includes(current)) return new Map()
  const vocabulary = parseApplicationTestTypes(proofStrategyDocument)
  const order = vocabulary.order ?? []
  const applications = ['FRONTEND', 'BACKEND', 'CONTRACT', 'DASHBOARD']
  const allowed = new Map(
    vocabulary.applications.map((app) => [app.name, new Set(app.types.map((type) => type.name))])
  )
  const declared = new Map()
  let previousApp = -1
  for (const segment of current.split(' + ')) {
    const [application, ...types] = segment.split('-')
    const appIndex = applications.indexOf(application)
    const indices = types.map((type) => order.indexOf(type))
    if (
      appIndex < 0 ||
      appIndex <= previousApp ||
      !types.length ||
      !allowed.has(application) ||
      types.some((type) => !allowed.get(application).has(type)) ||
      indices.some((index, i) => index < 0 || (i > 0 && index <= indices[i - 1]))
    ) {
      errors.push(`${location} has invalid or unordered reviewed evidence for ${row.id}.`)
      return null
    }
    previousApp = appIndex
    declared.set(application, new Set(types))
  }
  const candidates = new Set()
  for (const reference of usableReferences) {
    if (reference.id !== row.id) continue
    const candidate = summarizeComposableEvidence(row.id, [reference], proofStrategyDocument)
    if (!candidate.unknown && !['Not assessed', 'None identified'].includes(candidate.value)) {
      for (const group of candidate.value.split(' + ')) {
        const [application, ...types] = group.split('-')
        for (const type of types) candidates.add(`${application}-${type}`)
      }
    }
  }
  for (const [application, types] of declared) {
    for (const type of types) {
      if (!candidates.has(`${application}-${type}`)) {
        errors.push(
          `${location} declares reviewed ${application}-${type} evidence without an active associated test for ${row.id}.`
        )
      }
    }
  }
  return declared
}

function validateComposableCoverageRow(
  row,
  strategies,
  usableReferences,
  proofStrategyDocument,
  errors
) {
  const location = `${row.documentPath}:${row.line}`
  const expectedHeader = ['Acceptance Criterion', 'Proof Strategy', 'Current Evidence', 'Status']
  if (!row.header || row.header.join('|') !== expectedHeader.join('|')) {
    errors.push(`${location} must use the four shared proof assessment columns in order.`)
  }
  if (strategies.some((strategy) => !strategy)) {
    errors.push(`${location} references an unknown composable proof strategy for ${row.id}.`)
    return
  }
  if (
    !['✅ Met', '⚠️ Insufficient', '❌ Missing', '🔎 Unverified', '📝 Pending'].includes(row.status)
  ) {
    errors.push(`${location} uses unsupported composable assessment status ${row.status}.`)
  }
  if (
    normalizeReviewedEvidence(row.current) === 'Not assessed' &&
    ['❌ Missing', '⚠️ Insufficient'].includes(row.status)
  ) {
    errors.push(`${location} cannot assert a confirmed gap while evidence is Not assessed.`)
  }
  const declared = validateReviewedEvidence(row, usableReferences, proofStrategyDocument, errors)
  if (!declared) return
  const satisfied = strategies.filter((strategy) =>
    strategy.types.every((type) => declared.get(strategy.application.toUpperCase())?.has(type))
  ).length
  if (row.status === '✅ Met' && satisfied !== strategies.length) {
    errors.push(`${location} cannot mark ${row.id} met without all required reviewed evidence.`)
  }
  if (satisfied === strategies.length && !['✅ Met', '📝 Pending'].includes(row.status)) {
    errors.push(
      `${location} must mark ${row.id} Met when every required type is reviewed, unless the decision is Pending.`
    )
  }
  const hasRequiredEvidence = strategies.some((strategy) =>
    strategy.types.some((type) => declared.get(strategy.application.toUpperCase())?.has(type))
  )
  if (
    hasRequiredEvidence &&
    satisfied < strategies.length &&
    !['⚠️ Insufficient', '📝 Pending'].includes(row.status)
  ) {
    errors.push(
      `${location} must mark ${row.id} Insufficient when only some strategies are verified.`
    )
  }
}

function validateAcceptanceCoverageRows({
  featureDocuments,
  proofStrategyDocument,
  criteria,
  references,
  testDocuments
}) {
  const errors = []
  // Locate runnable representative declarations once. A marker in a comment,
  // skipped test, or unrelated suite alone cannot satisfy a Met assessment.
  const usableReferences = testDocuments.flatMap((document) =>
    representativeCases(document).flatMap((testCase) =>
      [...testCase.ids].map((id) => ({ documentPath: document.path, id, e2eMode: testCase.mode }))
    )
  )
  const criteriaById = new Map(criteria.map((criterion) => [criterion.id, criterion]))
  const coverageById = new Map(
    summarizeAcceptanceCriterionCoverage(criteria, references).map((criterion) => [
      criterion.id,
      criterion
    ])
  )
  const sharedStrategies = proofStrategyDocument
    ? validateProofStrategyDefinitions(parseProofStrategies(proofStrategyDocument), errors)
    : null
  const composableStrategies = validateComposableStrategies(
    proofStrategyDocument,
    sharedStrategies,
    errors
  )
  if (proofStrategyDocument && sharedStrategies.size === 0 && composableStrategies.size === 0) {
    errors.push(`${proofStrategyDocument.path} has no proof-strategy definitions.`)
  }

  for (const document of featureDocuments) {
    const strategiesById =
      sharedStrategies ?? validateProofStrategyDefinitions(parseProofStrategies(document), errors)

    const rows = parseAcceptanceCoverageRows(document, proofStrategyDocument)
    const schemasByCriterion = new Map()
    for (const row of rows) {
      if (row.schema === 'malformed') continue
      const schemas = schemasByCriterion.get(row.id) ?? new Set()
      const pendingInComposableRegistry =
        row.expected === 'Decision pending' &&
        proofStrategyDocument &&
        parseApplicationTestTypes(proofStrategyDocument).applications.length > 0
      schemas.add(
        row.schema === 'composable' || pendingInComposableRegistry ? 'composable' : 'legacy'
      )
      schemasByCriterion.set(row.id, schemas)
    }
    for (const [id, schemas] of schemasByCriterion) {
      if (schemas.size > 1)
        errors.push(`${document.path} cannot mix legacy and composable assessments for ${id}.`)
    }
    const coveredStories = new Set(rows.map((row) => row.storyId))
    const rowsById = new Map()
    const reviewedById = new Map()

    for (const row of rows) {
      const location = `${row.documentPath}:${row.line}`
      const criterion = criteriaById.get(row.id)
      if (!criterion) {
        errors.push(`${location} declares coverage for unknown acceptance criterion ${row.id}.`)
        continue
      }
      if (criterion.storyId !== row.storyId) {
        errors.push(
          `${location} declares ${row.id} under ${row.storyId}, but it belongs to ${criterion.storyId}.`
        )
      }
      if (row.schema === 'malformed') {
        errors.push(`${location} has a malformed test-coverage row for ${row.id}.`)
        continue
      }
      const obligations = rowsById.get(row.id) ?? new Map()
      const assignment = row.strategyId ?? row.expected
      if (obligations.has(assignment)) {
        errors.push(`${location} duplicates proof strategy ${assignment} for ${row.id}.`)
        continue
      }
      obligations.set(assignment, row)
      rowsById.set(row.id, obligations)

      const isReviewedRow =
        row.schema === 'composable' ||
        (row.expected === 'Decision pending' &&
          proofStrategyDocument &&
          parseApplicationTestTypes(proofStrategyDocument).applications.length > 0)
      if (isReviewedRow) {
        const current = normalizeReviewedEvidence(row.current)
        if (reviewedById.has(row.id) && reviewedById.get(row.id) !== current) {
          errors.push(`${location} must repeat the same reviewed evidence for ${row.id}.`)
        } else reviewedById.set(row.id, current)
      }
      if (row.schema === 'composable') {
        const ids = row.strategyIds ?? [row.strategyId]
        if (new Set(ids).size !== ids.length)
          errors.push(`${location} repeats a proof strategy for ${row.id}.`)
        validateComposableCoverageRow(
          row,
          ids.map((id) => composableStrategies.get(id)),
          usableReferences,
          proofStrategyDocument,
          errors
        )
        continue
      }

      if (proofStrategyDocument && !row.strategyId && row.expected !== 'Decision pending') {
        errors.push(`${location} must reference a shared proof strategy for ${row.id}.`)
        continue
      }

      const strategy = row.strategyId ? strategiesById.get(row.strategyId) : null
      if (row.strategyId && !strategy) {
        errors.push(
          `${location} references unknown proof strategy ${row.strategyId} for ${row.id}.`
        )
        continue
      }

      if (row.expected === 'Decision pending') {
        if (
          proofStrategyDocument &&
          parseApplicationTestTypes(proofStrategyDocument).applications.length
        ) {
          if (row.status !== '📝 Pending') {
            errors.push(`${location} must use Pending when the proof decision is unresolved.`)
          }
          validateReviewedEvidence(row, usableReferences, proofStrategyDocument, errors)
        } else if (
          criterion.checked ||
          row.current !== 'None linked' ||
          row.status !== '📝 Pending'
        ) {
          errors.push(
            `${location} may defer a proof decision only for an unchecked criterion without linked evidence.`
          )
        }
        continue
      }

      if (row.responsibilities !== null) {
        const responsibilityLabels = row.responsibilities.split(' + ').map((label) => label.trim())
        const invalidResponsibilities = responsibilityLabels.filter(
          (label) => !ACCEPTANCE_RESPONSIBILITY_LABELS.includes(label)
        )
        if (invalidResponsibilities.length > 0) {
          errors.push(
            `${location} uses unsupported responsibilities ${invalidResponsibilities.join(', ')} for ${row.id}.`
          )
        }
        if (!row.rationale) {
          errors.push(`${location} is missing a proof rationale for ${row.id}.`)
        }
      }

      const expected = strategy?.expected ?? row.expected
      const expectedLabels = expected.split(' + ').map((label) => label.trim())
      const invalidExpected = expectedLabels.filter(
        (label) => !ACCEPTANCE_COVERAGE_LABELS.includes(label)
      )
      if (invalidExpected.length > 0) {
        errors.push(
          `${location} uses unsupported expected coverage ${invalidExpected.join(', ')} for ${row.id}.`
        )
        continue
      }

      const currentLabels = acceptanceCoverageLabels(coverageById.get(row.id))
      const expectedCurrent = currentLabels.length > 0 ? currentLabels.join(' + ') : 'None linked'
      if (row.current !== expectedCurrent) {
        errors.push(
          `${location} reports ${row.current} for ${row.id}; current representative coverage is ${expectedCurrent}.`
        )
      }

      const hasExpectedCoverage = expectedLabels.every((label) => currentLabels.includes(label))
      const expectedStatus = hasExpectedCoverage
        ? '✅ Met'
        : currentLabels.length > 0
          ? '⚠️ Insufficient'
          : '❌ Missing'
      const conservativeReview =
        hasExpectedCoverage && ['⚠️ Insufficient', '🔎 Unverified'].includes(row.status)
      if (row.status !== expectedStatus && !conservativeReview) {
        errors.push(`${location} reports ${row.status} for ${row.id}; expected ${expectedStatus}.`)
      }
    }

    for (const criterion of criteria.filter(
      (candidate) =>
        candidate.documentPath === document.path && coveredStories.has(candidate.storyId)
    )) {
      if (!rowsById.has(criterion.id)) {
        errors.push(
          `${document.path} is missing a test-coverage row for ${criterion.id} under ${criterion.storyId}.`
        )
      }
    }
  }

  return errors
}

export function validateAcceptanceCriteriaTraceability({
  featureDocuments,
  testDocuments,
  proofStrategyDocument = null,
  enforceFeatureCoverage = false
}) {
  const errors = []
  if (enforceFeatureCoverage) {
    if (!proofStrategyDocument) {
      errors.push('Strict feature coverage requires the shared proof-strategy registry.')
    }
    errors.push(...validateFeatureCoverageStructure(featureDocuments, proofStrategyDocument))
  }
  const criteria = featureDocuments.flatMap(parseAcceptanceCriteria)
  const criteriaById = new Map()
  const criteriaByStory = new Map()

  for (const criterion of criteria) {
    const location = `${criterion.documentPath}:${criterion.line}`
    if (!criterion.id) {
      errors.push(`${location} is missing an acceptance-criterion ID for ${criterion.storyId}.`)
      continue
    }

    const prefix = `AC-${criterion.storyId}-`
    if (!criterion.id.startsWith(prefix)) {
      errors.push(
        `${location} uses ${criterion.id}, which does not belong to ${criterion.storyId}.`
      )
      continue
    }

    const known = criteriaById.get(criterion.id)
    if (known) {
      errors.push(
        `${location} duplicates ${criterion.id}, already used at ${known.documentPath}:${known.line}.`
      )
      continue
    }

    criteriaById.set(criterion.id, criterion)
    const storyCriteria = criteriaByStory.get(criterion.storyId) ?? []
    storyCriteria.push(criterion)
    criteriaByStory.set(criterion.storyId, storyCriteria)
  }

  for (const [storyId, storyCriteria] of criteriaByStory) {
    const invalid = storyCriteria
      .map((criterion) => criterion.id.slice(`AC-${storyId}-`.length))
      .filter((sequence) => !/^(?:0[1-9]|[1-9]\d+)$/.test(sequence))
    if (invalid.length > 0) {
      errors.push(
        `${storyId} must use positive acceptance-criterion sequence numbers with at least two digits and no redundant leading zeros; invalid: ${invalid.join(', ')}.`
      )
    }
  }

  const references = testDocuments.flatMap(acceptanceCriterionReferences)
  const composableCriteria = new Set(
    featureDocuments
      .flatMap((document) => parseAcceptanceCoverageRows(document, proofStrategyDocument))
      .filter(
        (row) =>
          row.schema === 'composable' ||
          (row.expected === 'Decision pending' &&
            proofStrategyDocument &&
            parseApplicationTestTypes(proofStrategyDocument).applications.length > 0)
      )
      .map((row) => row.id)
  )

  for (const comment of testDocuments.flatMap(singleIdCoverageComments)) {
    errors.push(
      `${comment.documentPath}:${comment.line} uses a Covers block for only ${comment.id}; put the ID in the representative test or suite title instead.`
    )
  }

  for (const reference of references) {
    const criterion = criteriaById.get(reference.id)
    if (!criterion) {
      errors.push(
        `${reference.documentPath} references unknown acceptance criterion ${reference.id}.`
      )
    } else if (!criterion.checked && !composableCriteria.has(reference.id)) {
      errors.push(
        `${reference.documentPath} references unchecked acceptance criterion ${reference.id} at ${criterion.documentPath}:${criterion.line}.`
      )
    }
  }

  errors.push(
    ...validateAcceptanceCoverageRows({
      featureDocuments,
      proofStrategyDocument,
      criteria,
      references,
      testDocuments
    })
  )

  return { errors, criteria, references }
}
