import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '~': fileURLToPath(new URL('./app', import.meta.url)),
      '@': fileURLToPath(new URL('./app', import.meta.url)),
      '~~': fileURLToPath(new URL('./', import.meta.url)),
      '#imports': 'nuxt/app'
    }
  },
  test: {
    environment: 'jsdom',
    include: ['test/**/*.spec.ts'],
    coverage: {
      provider: 'istanbul',
      include: ['app/**/*.{vue,ts,js}', 'server/**/*.{ts,js}'],
      exclude: ['**/*.d.ts', 'app/artifacts/abi/**/generated.ts']
    }
  }
})
