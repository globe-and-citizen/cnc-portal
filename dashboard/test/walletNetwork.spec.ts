import { reactive, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useChainValidator } from '~/composables/useChainValidator'
import { useWalletAddress } from '~/composables/useWalletAddress'

const chain = ref<number>()
const switchChain = vi.fn()
const local = ref('')
vi.mock('@wagmi/vue', () => ({ useChainId: () => chain, useSwitchChain: () => ({ switchChain }) }))
vi.mock('@vueuse/core', () => ({ useLocalStorage: () => local }))
const account = '0x1111111111111111111111111111111111111111'
const other = '0x2222222222222222222222222222222222222222'

beforeEach(() => {
  switchChain.mockReset()
  local.value = ''
  chain.value = undefined
  vi.stubGlobal('useRuntimeConfig', () => ({ public: { chainId: '137' } }))
})
afterEach(() => vi.unstubAllGlobals())

describe('wallet network and tab selection', () => {
  it('only requests a switch when connected to a different chain', async () => {
    const validator = useChainValidator()
    expect(validator.expectedChainId.value).toBe(137)
    await validator.switchToCorrectChain()
    expect(switchChain).not.toHaveBeenCalled()
    chain.value = 137
    expect(validator.isCorrectChain.value).toBe(true)
    await validator.switchToCorrectChain()
    expect(switchChain).not.toHaveBeenCalled()
    chain.value = 1
    expect(validator.isCorrectChain.value).toBe(false)
    await validator.switchToCorrectChain()
    expect(switchChain).toHaveBeenCalledExactlyOnceWith({ chainId: 137 })
    switchChain.mockRejectedValueOnce(new Error('declined'))
    await expect(validator.switchToCorrectChain()).rejects.toThrow('declined')
  })

  it('preserves the active tab address while typing and keeps unrelated query parameters', () => {
    const route = reactive({ query: { period: 'week' } as Record<string, string> })
    const replace = vi.fn()
    vi.stubGlobal('useRoute', () => route)
    vi.stubGlobal('useRouter', () => ({ replace }))
    local.value = account
    const selected = useWalletAddress()
    expect(selected.address.value).toBe(account)
    route.query.address = ' ' + other + ' '
    expect(selected.address.value).toBe(other)
    selected.set('0x12')
    expect(local.value).toBe('0x12')
    expect(selected.address.value).toBe(other)
    expect(replace).not.toHaveBeenCalled()
    selected.set(' ' + account + ' ')
    expect(replace).toHaveBeenCalledExactlyOnceWith({ query: { period: 'week', address: account } })
    route.query.address = account
    selected.set(account)
    expect(replace).toHaveBeenCalledTimes(1)
    selected.set('')
    expect(replace).toHaveBeenLastCalledWith({ query: { period: 'week' } })
    delete route.query.address
    selected.set('')
    expect(replace).toHaveBeenCalledTimes(2)
  })
})
