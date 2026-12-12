import {
  API_SURFACE_LIMITS,
  collectProjectMetrics,
  collectSourceMetrics,
  compareBaselines,
  findMatchingDelimiter,
  main,
  validateMetrics
} from '../check-api-surface.mjs'
import { createProject, recordReferenceBaseline } from './project-fixture.mjs'
import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

const createBaseline = (exceptions = []) => ({
  version: 1,
  limits: API_SURFACE_LIMITS,
  exceptions
})

describe('client API surface ratchet', () => {
  it('measures component props and exposed members', () => {
    const metrics = collectSourceMetrics(
      `<script setup lang="ts">
        interface Props {
          one: string
          two: string
          three: string
          four: string
          five: string
          six: string
          seven: string
          eight: string
        }
        defineProps<Props>()
        defineExpose({ reset, focus })
      </script>`,
      'src/components/ExampleComponent.vue'
    )

    assert.ok(metrics.some((metric) => metric.metric === 'componentProps' && metric.actual === 8))
    assert.ok(
      metrics.some((metric) => metric.metric === 'componentExposedMembers' && metric.actual === 2)
    )
  })

  it('measures composable inputs through an options interface and returned members', () => {
    const metrics = collectSourceMetrics(
      `interface Options {
        one: string
        two: string
        three: string
        four: string
        five: string
      }
      export function useExample(options: Options) {
        return { one, two, three, four, five, six, seven, eight, nine }
      }`,
      'src/composables/useExample.ts'
    )

    assert.ok(
      metrics.some(
        (metric) =>
          metric.subject === 'useExample' &&
          metric.metric === 'composableDependencies' &&
          metric.actual === 5
      )
    )
    assert.ok(
      metrics.some(
        (metric) =>
          metric.subject === 'useExample' &&
          metric.metric === 'composableReturnMembers' &&
          metric.actual === 9
      )
    )
  })

  it('rejects new violations and stale exceptions', () => {
    const metrics = [
      {
        path: 'src/composables/useExample.ts',
        subject: 'useExample',
        metric: 'composableReturnMembers',
        actual: 9
      }
    ]

    assert.equal(
      validateMetrics(metrics, createBaseline())[0]?.message,
      'new violation: 9 exceeds the limit of 8'
    )

    assert.match(
      validateMetrics(
        [{ ...metrics[0], actual: 8 }],
        createBaseline([
          {
            path: 'src/composables/useExample.ts',
            subject: 'useExample',
            metric: 'composableReturnMembers',
            allowed: 9
          }
        ])
      )[0]?.message ?? '',
      /stale baseline exception/
    )
  })

  it('allows a documented exception without expanding the baseline', () => {
    const metrics = collectSourceMetrics(
      `// @api-surface-exception composableReturnMembers: Stable adapter boundary tracked in #123.
      export function useExample() {
        return { one, two, three, four, five, six, seven, eight, nine }
      }`,
      'src/composables/useExample.ts'
    )

    assert.deepEqual(validateMetrics(metrics, createBaseline()), [])
  })

  it('requires an issue reference for an exception annotation', () => {
    const metrics = collectSourceMetrics(
      `// @api-surface-exception composableReturnMembers: Stable adapter boundary.
      export function useExample() {
        return { one, two, three, four, five, six, seven, eight, nine }
      }`,
      'src/composables/useExample.ts'
    )

    assert.match(
      validateMetrics(metrics, createBaseline())[0]?.message ?? '',
      /invalid exception: link its tracking issue/
    )
  })

  it('rejects a growing baseline', () => {
    const reference = createBaseline([
      {
        path: 'src/composables/useExample.ts',
        subject: 'useExample',
        metric: 'composableReturnMembers',
        allowed: 9
      }
    ])
    const candidate = createBaseline([
      {
        path: 'src/composables/useExample.ts',
        subject: 'useExample',
        metric: 'composableReturnMembers',
        allowed: 10
      },
      {
        path: 'src/components/ExampleComponent.vue',
        subject: 'component',
        metric: 'componentProps',
        allowed: 8
      }
    ])

    assert.deepEqual(compareBaselines(reference, candidate), [
      'baseline allowance increased for src/composables/useExample.ts:useExample:composableReturnMembers: 9 to 10',
      'new baseline exception: src/components/ExampleComponent.vue:component:componentProps'
    ])
  })
})

it('recognizes Vue runtime props and nested declarations without splitting strings, generics or comments', () => {
  const source = `type Settings = { pair: [number, number]; size: Record<string, number> }
    defineProps<Settings>()
    defineProps<{tokens: string[]; mode: "light" | "dark"}>()
    defineProps({ kind: { type: String, default: "x,y" }, /* { } */ flag: Boolean, theme: String })
    defineExpose({ name: "a,b", /* { */ focus, // }
      reset })`
  const metrics = collectSourceMetrics(source, 'src/Control.vue')
  assert.deepEqual(
    metrics.map(({ metric, actual }) => [metric, actual]),
    [
      ['componentProps', 3],
      ['componentExposedMembers', 3]
    ]
  )
  const escaped = collectSourceMetrics(
    String.raw`defineExpose({ label: "a\"b", reset })`,
    'src/Field.vue'
  )
  assert.equal(escaped.find((item) => item.metric === 'componentExposedMembers').actual, 2)
  const fragment = String.raw`{ label: "a\"}", /* } */ options: {} }`
  assert.equal(findMatchingDelimiter(fragment, 0), fragment.length - 1)
  assert.equal(findMatchingDelimiter('{nested:{}}'.slice(0, -1), 0), -1)
})

it('measures destructured arrow composables and skips declarations without a body', () => {
  const source = `export const usePanel = async ({page, size}, selected: Id, ) => {
    return { name: "a,b", values: [1, 2], state: { existing: true } }
  }`
  const path = 'src/composables/usePanel.ts'
  assert.deepEqual(
    collectSourceMetrics(source, path).map((item) => item.actual),
    [3, 3]
  )
  for (const fragment of [
    'export function usePanel(',
    'export function usePanel()',
    'export function usePanel() {',
    'export const usePanel = (',
    'export const usePanel = ()',
    'export const usePanel = () =>'
  ]) {
    assert.deepEqual(collectSourceMetrics(fragment, path), [])
  }
})

it('checks production files under a supplied directory and reports regressions and stale exemptions', async (t) => {
  const view = 'defineExpose({ reset, focus })'
  const project = await createProject(t, {
    'src/Card.vue': view,
    'src/nested/Card.spec.vue': view,
    'src/__tests__/Card.vue': view,
    'src/node_modules/pkg/Other.vue': view,
    'src/.generated/Other.vue': view,
    'src/helpers/readme.md': view
  })
  const metrics = await collectProjectMetrics(project.sourceDirectory)
  assert.equal(metrics.length, 2)
  assert.ok(metrics.every((item) => item.path === project.sourcePath('src/Card.vue')))
  const exposed = metrics.find((item) => item.metric === 'componentExposedMembers')
  await recordReferenceBaseline(t, project, 'api-surface-baseline.json', createBaseline())
  const baselineFile = await project.put('baseline.json', JSON.stringify(createBaseline()))
  const log = t.mock.method(console, 'log', () => {})
  const errors = t.mock.method(console, 'error', () => {})
  assert.equal(await main({ baselineFile, sourceDirectory: project.sourceDirectory }), 1)
  assert.ok(errors.mock.calls.some((call) => call.arguments[0].includes('new violation')))
  const baseline = createBaseline([{ ...exposed, allowed: 1 }])
  assert.match(validateMetrics(metrics, baseline)[0].message, /regression: 2 exceeds/)
  assert.match(validateMetrics([], baseline)[0].message, /stale baseline/)
  assert.deepEqual(
    compareBaselines(createBaseline(), { ...createBaseline(), limits: { componentProps: 8 } }),
    ['limit componentProps increased from 7 to 8']
  )
  await project.put('src/Card.vue', 'defineProps<{ name: string }>()')
  assert.equal(await main({ baselineFile, sourceDirectory: project.sourceDirectory }), 0)
  assert.match(log.mock.calls.at(-1).arguments[0], /within its ratchet baseline/)
  await project.put(
    'baseline.json',
    JSON.stringify({ ...createBaseline(), limits: { componentProps: 8 } })
  )
  assert.equal(await main({ baselineFile, sourceDirectory: project.sourceDirectory }), 1)
  assert.ok(
    errors.mock.calls.some((call) => call.arguments[0].includes('limit componentProps increased'))
  )
})
