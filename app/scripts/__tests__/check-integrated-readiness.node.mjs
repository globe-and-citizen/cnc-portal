import { REQUIRED_DEPLOYMENTS, checkIntegratedReadiness } from '../check-integrated-readiness.mjs'
import assert from 'node:assert/strict'
import { createProject } from './project-fixture.mjs'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import test from 'node:test'

const manifest = Object.fromEntries(
  REQUIRED_DEPLOYMENTS.map((key, index) => [key, `0x${(index + 1).toString(16).padStart(40, '0')}`])
)

function localResponses({ backendStatus = 200, chainId = '0x7a69', missingCode } = {}) {
  const methods = []
  return {
    methods,
    fetchImpl: async (url, options = {}) => {
      const requestUrl = new URL(url)
      if (requestUrl.pathname === '/api/health/readiness') {
        return Response.json(
          {
            success: backendStatus === 200,
            status: backendStatus === 200 ? 'ready' : 'not_ready',
            checks: { database: backendStatus === 200 ? 'ready' : 'unready', chain: 'ready' },
            chainId: 31_337,
            expectedChainId: 31_337
          },
          { status: backendStatus }
        )
      }
      if (options.method === 'POST') {
        const { method, params } = JSON.parse(options.body)
        methods.push(method)
        return Response.json({
          jsonrpc: '2.0',
          id: 1,
          result: method === 'eth_chainId' ? chainId : params[0] === missingCode ? '0x' : '0x6000'
        })
      }
      return new Response('frontend', { status: 200 })
    }
  }
}

function checkWith(fetchImpl, deployments = manifest) {
  return checkIntegratedReadiness({
    frontendUrl: new URL('http://127.0.0.1:5173'),
    backendUrl: new URL('http://127.0.0.1:3000'),
    rpcUrl: new URL('http://127.0.0.1:8545'),
    manifest: deployments,
    fetchImpl
  })
}

test('checks service readiness, chain identity, and shared contracts', async () => {
  const responses = localResponses()
  assert.equal(await checkWith(responses.fetchImpl), REQUIRED_DEPLOYMENTS.length)
  assert.equal(responses.methods.filter((method) => method === 'eth_chainId').length, 1)
  assert.equal(
    responses.methods.filter((method) => method === 'eth_getCode').length,
    REQUIRED_DEPLOYMENTS.length
  )
})

test('stops before chain checks when the backend reports an unready database', async () => {
  const responses = localResponses({ backendStatus: 503 })
  await assert.rejects(checkWith(responses.fetchImpl), /readiness returned HTTP 503/)
  assert.deepEqual(responses.methods, [])
})

test('rejects a different local chain', async () => {
  const responses = localResponses({ chainId: '0x1' })
  await assert.rejects(checkWith(responses.fetchImpl), /does not match/)
  assert.deepEqual(responses.methods, ['eth_chainId'])
})

test('rejects missing manifest entries or missing deployment code', async () => {
  const responses = localResponses()
  const incomplete = { ...manifest }
  delete incomplete['Officer#FactoryBeacon']
  await assert.rejects(checkWith(responses.fetchImpl, incomplete), /missing Officer#FactoryBeacon/)

  const missingCode = localResponses({ missingCode: manifest['MockTokens#USDC'] })
  await assert.rejects(checkWith(missingCode.fetchImpl), /missing code for MockTokens#USDC/)
})

test('does not make a feature-specific deployment a shared prerequisite', async () => {
  const responses = localResponses({ missingCode: '0x00000000000000000000000000000000000000ff' })
  const withSafe = {
    ...manifest,
    'SafeInfraModule#SafeL2': '0x00000000000000000000000000000000000000ff'
  }
  assert.equal(await checkWith(responses.fetchImpl, withSafe), REQUIRED_DEPLOYMENTS.length)
  assert.equal(
    responses.methods.filter((method) => method === 'eth_getCode').length,
    REQUIRED_DEPLOYMENTS.length
  )
})

test('fails on an unhealthy frontend and rejects invalid RPC payloads or HTTP statuses', async () => {
  await assert.rejects(
    checkWith(async () => new Response(null, { status: 502 })),
    /frontend returned HTTP 502/
  )
  for (const [reply, message] of [
    [new Response(null, { status: 429 }), /eth_chainId returned HTTP 429/],
    [Response.json({ error: { code: -1 } }), /invalid RPC result/],
    [Response.json({ result: 31337 }), /invalid RPC result/]
  ]) {
    const ready = localResponses()
    await assert.rejects(
      checkWith((url, options) =>
        options.method === 'POST' ? reply : ready.fetchImpl(url, options)
      ),
      message
    )
  }
})

test('rejects malformed deployment manifests before attempting contract reads', async () => {
  for (const invalid of [null, 'path', []]) {
    const ready = localResponses()
    await assert.rejects(checkWith(ready.fetchImpl, invalid), /deployment manifest is invalid/)
    assert.deepEqual(ready.methods, ['eth_chainId'])
  }
  for (const invalid of [null, '0x12']) {
    const ready = localResponses()
    await assert.rejects(
      checkWith(ready.fetchImpl, { ...manifest, 'MockTokens#USDC': invalid }),
      /invalid MockTokens#USDC address/
    )
    assert.deepEqual(ready.methods, ['eth_chainId'])
  }
})

test('checks each field of a successful health response before sending chain RPCs', async () => {
  const healthy = {
    success: true,
    status: 'ready',
    checks: { chain: 'ready', database: 'ready' },
    chainId: 31337,
    expectedChainId: 31337
  }
  for (const override of [
    { success: false },
    { status: 'starting' },
    { checks: undefined },
    { checks: { database: 'ready', chain: 'offline' } },
    { chainId: 1 },
    { expectedChainId: 1 }
  ]) {
    const ready = localResponses()
    await assert.rejects(
      checkWith((url, options) =>
        new URL(url).pathname === '/api/health/readiness'
          ? Response.json({ ...healthy, ...override })
          : ready.fetchImpl(url, options)
      ),
      /database or chain is not ready/
    )
    assert.deepEqual(ready.methods, [])
  }
})

test('validates local CLI URLs and checks the committed manifest with an isolated transport', async (t) => {
  const project = await createProject(t, {})
  const preload = await project.put(
    'mock-transport.mjs',
    `
    globalThis.fetch = async (url, options = {}) => {
      if (new URL(url).pathname === '/api/health/readiness') return Response.json({
        success: true, status: 'ready', checks: { chain: 'ready', database: 'ready' },
        chainId: 31337, expectedChainId: 31337
      })
      if (options.method === 'POST') return Response.json({
        result: JSON.parse(options.body).method === 'eth_chainId' ? '0x7a69' : '0x6000'
      })
      return new Response()
    }
  `
  )
  const app = fileURLToPath(new URL('../check-integrated-readiness.mjs', import.meta.url))
  const env = { ...process.env, CNC_E2E_BACKEND_URL: 'http://localhost' }
  delete env.BASE_URL
  delete env.CNC_E2E_RPC_URL
  const run = (overrides) =>
    spawnSync(process.execPath, ['--import', preload, app], {
      env: { ...env, ...overrides },
      encoding: 'utf8'
    })
  const success = run({})
  assert.equal(success.status, 0, success.stderr)
  assert.match(success.stdout, /5 shared contracts verified/)
  for (const [settings, message] of [
    [{ BASE_URL: 'https://localhost' }, /BASE_URL must point to a local HTTP service/],
    [{ BASE_URL: 'http://example.invalid' }, /BASE_URL must point to a local HTTP service/],
    [{ BASE_URL: 'http://user@localhost' }, /BASE_URL must point to a local HTTP service/],
    [{ BASE_URL: 'http://:pass@localhost' }, /BASE_URL must point to a local HTTP service/],
    [{ CNC_E2E_BACKEND_URL: '' }, /CNC_E2E_BACKEND_URL is required/]
  ]) {
    const failed = run(settings)
    assert.equal(failed.status, 1)
    assert.match(failed.stderr, message)
  }
})
