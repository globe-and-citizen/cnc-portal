import { configDefaults, defineConfig, mergeConfig } from 'vitest/config'

import dotenv from 'dotenv'
import { fileURLToPath } from 'node:url'
import viteConfig from './vite.config'

dotenv.config()
process.env.TZ = 'UTC'
const mockFiles = [
  'axios',
  'store',
  'composables',
  'wagmi.vue',
  'viem',
  'erc20',
  'elections',
  'bank',
  'treasury',
  'bod',
  'investor',
  'safeDepositRouter',
  'vesting',
  'fixedReturn',
  'nuxt-ui',
  'utils'
].map((name) => `./src/tests/setup/${name}.setup.ts`)

export default defineConfig(async (env) =>
  mergeConfig(await viteConfig(env), {
    test: {
      setupFiles: mockFiles,
      environment: 'jsdom',
      exclude: [...configDefaults.exclude, 'test/e2e/*', 'constant/*'],
      root: fileURLToPath(new URL('./', import.meta.url)),
      coverage: {
        provider: 'istanbul',
        include: ['src/**/*.{ts,js,vue}'],
        exclude: [
          'src/tests/**',
          'src/e2e/**',
          '**/__tests__/**',
          '**/*.{test,spec}.*',
          '**/*.d.ts',
          'src/artifacts/abi/**/generated.ts'
        ],
        enabled: process.env.VITE_ENABLE_COVERAGE === 'true'
      },
      env: {
        VITE_APP_SAFE_API_KEY: '',
        VITE_APP_NETWORK_ALIAS: 'hardhat'
      },
      globals: true
    }
  })
)
