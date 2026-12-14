import {
  ARCHITECTURE_CANDIDATE_LIMITS,
  collectArchitectureCandidatesFromSources,
  collectProjectArchitectureCandidates,
  compareBaselines,
  findMatchingDelimiter,
  main,
  validateArchitectureCandidates
} from '../check-architecture-candidates.mjs'
import { createProject, recordReferenceBaseline } from './project-fixture.mjs'
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

const createBaseline = (exceptions = []) => ({
  version: 1,
  limits: ARCHITECTURE_CANDIDATE_LIMITS,
  exceptions
})

describe('architecture candidate ratchet', () => {
  it('reports a component that receives a bundle of callback props', () => {
    const candidates = collectArchitectureCandidatesFromSources([
      {
        path: 'src/components/ExampleComponent.vue',
        source: `<script setup lang="ts">
          interface Props {
            first: () => void
            second: () => void
            third: () => void
            fourth: () => void
          }
          defineProps<Props>()
        </script>`
      }
    ])

    assert.deepEqual(candidates, [
      {
        path: 'src/components/ExampleComponent.vue',
        subject: 'component',
        metric: 'componentFunctionProps',
        actual: 4
      }
    ])
  })

  it('reports a component that relays several props to a child unchanged', () => {
    const candidates = collectArchitectureCandidatesFromSources([
      {
        path: 'src/components/ExampleComponent.vue',
        source: `<template>
          <Child :first="first" :second="second" :third="third" :fourth="fourth" />
        </template>
        <script setup lang="ts">
          import Child from './Child.vue'
          interface Props {
            first: string
            second: string
            third: string
            fourth: string
          }
          defineProps<Props>()
        </script>`
      }
    ])

    assert.deepEqual(candidates, [
      {
        path: 'src/components/ExampleComponent.vue',
        subject: 'component',
        metric: 'componentForwardedProps',
        actual: 4
      }
    ])
  })

  it('reports a single-consumer composable that orchestrates several hooks', () => {
    const candidates = collectArchitectureCandidatesFromSources([
      {
        path: 'src/composables/useExample.ts',
        source: `export function useExample() {
          const first = useFirst()
          const second = useSecond()
          return { one, two, three, four }
        }`
      },
      {
        path: 'src/components/ExampleComponent.vue',
        source: '<script setup>useExample()</script>'
      }
    ])

    assert.deepEqual(candidates, [
      {
        path: 'src/composables/useExample.ts',
        subject: 'useExample',
        metric: 'singleConsumerComposableNestedCalls',
        actual: 2,
        consumerCount: 1,
        returnMemberCount: 4
      }
    ])
  })

  it('does not report a composable used by more than one production consumer', () => {
    const candidates = collectArchitectureCandidatesFromSources([
      {
        path: 'src/composables/useExample.ts',
        source: `export function useExample() {
          const first = useFirst()
          const second = useSecond()
          return { one, two, three, four }
        }`
      },
      { path: 'src/components/FirstComponent.vue', source: '<script setup>useExample()</script>' },
      { path: 'src/components/SecondComponent.vue', source: '<script setup>useExample()</script>' }
    ])

    assert.deepEqual(candidates, [])
  })

  it('rejects a new candidate and removes stale baseline entries', () => {
    const candidate = {
      path: 'src/components/ExampleComponent.vue',
      subject: 'component',
      metric: 'componentFunctionProps',
      actual: 4
    }

    assert.equal(
      validateArchitectureCandidates([candidate], createBaseline())[0]?.message,
      'new architecture candidate: review or refactor it'
    )

    assert.match(
      validateArchitectureCandidates([], createBaseline([{ ...candidate, allowed: 4 }]))[0]
        ?.message ?? '',
      /stale baseline exception/
    )
  })

  it('rejects a baseline that adds new candidate allowances', () => {
    const reference = createBaseline([
      {
        path: 'src/components/ExistingComponent.vue',
        subject: 'component',
        metric: 'componentFunctionProps',
        allowed: 4
      }
    ])
    const candidate = createBaseline([
      ...reference.exceptions,
      {
        path: 'src/composables/useExample.ts',
        subject: 'useExample',
        metric: 'singleConsumerComposableNestedCalls',
        allowed: 2
      }
    ])

    assert.deepEqual(compareBaselines(reference, candidate), [
      'new baseline exception: src/composables/useExample.ts:useExample:singleConsumerComposableNestedCalls'
    ])
  })
})

it('handles aliases, readonly optional props, comments, escaped quotes and incomplete declarations', () => {
  const card = String.raw`import Child from './Child.vue'
    type Input = { readonly first?: string; second: [number, number]; third: { nested: number }; fourth: 'x,\'y' }
    defineProps<Input>()
    <template><Child v-bind="props" /></template>`
  const rows = collectArchitectureCandidatesFromSources([
    { path: 'src/Card.vue', source: card },
    { path: 'src/B.vue', source: card }
  ])
  assert.deepEqual(
    rows.map(({ path, metric, actual }) => [path, metric, actual]),
    [
      ['src/B.vue', 'componentForwardedProps', 4],
      ['src/Card.vue', 'componentForwardedProps', 4]
    ]
  )
  const fragment = String.raw`{ label: "a\"}", /* } */ nested: {
    // } ignored
  } }`
  assert.equal(findMatchingDelimiter(fragment, 0), fragment.length - 1)
  assert.equal(findMatchingDelimiter('{ /* unterminated', 0), -1)
  for (const source of [
    'defineProps<Missing>()',
    'defineProps<{ id: number',
    'defineProps<{ a: [number, number] }>()'
  ]) {
    assert.deepEqual(
      collectArchitectureCandidatesFromSources([{ path: 'src/Card.vue', source }]),
      []
    )
  }
  for (const source of [
    'export function useStuff(',
    'export function useStuff()',
    'export function useStuff() {',
    'export function useStuff() { useOne() }'
  ]) {
    assert.deepEqual(
      collectArchitectureCandidatesFromSources([{ path: 'src/composables/useStuff.ts', source }]),
      []
    )
  }
})

it('reports production candidates, counts their callers and identifies allowance growth', async (t) => {
  const source = 'export function useBilling() { useRates(); usePeriod(); return { a, b, c, d } }'
  const project = await createProject(t, {
    'src/composables/useBilling.ts': source,
    'src/Billing.vue': 'useBilling()',
    'src/tests/Additional.vue': 'useBilling()',
    'src/Billing.spec.vue': 'useBilling()',
    'src/node_modules/Dependency.vue': 'useBilling()',
    'src/.generated/Unused.vue': 'useBilling()',
    'src/Notes.md': 'useBilling()'
  })
  const [candidate] = await collectProjectArchitectureCandidates(project.sourceDirectory)
  assert.deepEqual(candidate, {
    path: project.sourcePath('src/composables/useBilling.ts'),
    subject: 'useBilling',
    metric: 'singleConsumerComposableNestedCalls',
    actual: 2,
    consumerCount: 1,
    returnMemberCount: 4
  })
  await recordReferenceBaseline(
    t,
    project,
    'architecture-candidate-baseline.json',
    createBaseline()
  )
  const baselineFile = await project.put('baseline.json', JSON.stringify(createBaseline()))
  const options = { baselineFile, sourceDirectory: project.sourceDirectory }
  const info = t.mock.method(console, 'log', () => {})
  const errors = t.mock.method(console, 'error', () => {})
  assert.equal(await main({ ...options, report: true }), 0)
  assert.ok(
    info.mock.calls.some((call) =>
      call.arguments[0].includes('1 production consumer and 4 returned members')
    )
  )
  assert.equal(await main(options), 1)
  assert.ok(
    errors.mock.calls.some((call) => call.arguments[0].includes('new architecture candidate'))
  )
  const old = createBaseline([{ ...candidate, allowed: 1 }])
  const updated = createBaseline([{ ...candidate, allowed: 2 }])
  assert.match(validateArchitectureCandidates([candidate], old)[0].message, /regression: 2 exceeds/)
  assert.deepEqual(validateArchitectureCandidates([candidate], updated), [])
  assert.match(compareBaselines(old, updated)[0], /baseline allowance increased/)
  await project.put('baseline.json', JSON.stringify(updated))
  assert.equal(await main(options), 1)
  assert.ok(errors.mock.calls.some((call) => call.arguments[0].includes('new baseline exception')))
  await project.put('baseline.json', JSON.stringify(createBaseline()))
  await project.put('src/Second.vue', 'useBilling()')
  assert.equal(await main({ ...options, report: true }), 0)
  assert.match(info.mock.calls.at(-1).arguments[0], /no architecture candidates/)
  assert.equal(await main(options), 0)
})
