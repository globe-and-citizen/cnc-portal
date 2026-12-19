import { type Ref, computed, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useOfficerBeaconFolder, useOfficerBeaconFolderQuery } from '../useOfficerBeaconFolder'
import type { FolderVersion } from '@/artifacts/registry'
import addresses from '@/artifacts/deployed_addresses/V1/chain-137.json'
import { mockWagmiCore } from '@/tests/mocks'
import { useQuery } from '@tanstack/vue-query'

vi.mock('@/constant', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/constant')>()),
  currentChainId: 137
}))

const officer = '0x1111111111111111111111111111111111111111'
const slot = '0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50'

function latest() {
  return vi.mocked(useQuery).mock.lastCall![0] as {
    queryKey: Ref<unknown[]>
    enabled: Ref<boolean>
    queryFn: () => Promise<FolderVersion | null>
  }
}

describe('Officer proxy beacon lookup', () => {
  it('reads the proxy slot, resolves a known beacon and tracks the selected Officer', async () => {
    const getStorageAt = vi
      .fn()
      .mockResolvedValue('0x' + '0'.repeat(24) + addresses['Officer#FactoryBeacon'].slice(2))
    mockWagmiCore.getPublicClient.mockReturnValue({ getStorageAt })
    const address = ref<string>()
    const data = ref<FolderVersion | null>(null)
    const isPending = ref(true)
    const isError = ref(false)
    vi.mocked(useQuery).mockReturnValueOnce({ data, isPending, isError } as unknown as ReturnType<
      typeof useQuery
    >)
    const result = useOfficerBeaconFolderQuery(computed(() => address.value))
    const query = latest()
    expect(query.enabled.value).toBe(false)
    expect(query.queryKey.value).toEqual(['officer-beacon-folder', undefined])
    expect(await query.queryFn()).toBeNull()
    expect(getStorageAt).not.toHaveBeenCalled()
    address.value = officer
    expect(query.enabled.value).toBe(true)
    expect(query.queryKey.value).toEqual(['officer-beacon-folder', officer])
    expect(result.folder.value).toBeUndefined()
    data.value = await query.queryFn()
    expect(result.folder.value).toBe('V1')
    expect(result.isError).toBe(isError)
    expect(result.isPending).toBe(isPending)
    expect(getStorageAt).toHaveBeenCalledWith({ address: officer, slot })
  })
  it('leaves unknown generations unresolved and exposes transport failures to the query', async () => {
    mockWagmiCore.getPublicClient.mockReturnValue(undefined)
    const folder = useOfficerBeaconFolder(computed(() => officer))
    const query = latest()
    expect(folder.value).toBeUndefined()
    expect(await query.queryFn()).toBeNull()
    const getStorageAt = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce('0x' + '0'.repeat(64))
      .mockResolvedValueOnce('0x' + '1'.repeat(64))
      .mockRejectedValueOnce(new Error('transport'))
    mockWagmiCore.getPublicClient.mockReturnValue({ getStorageAt })
    expect(await query.queryFn()).toBeNull()
    expect(await query.queryFn()).toBeNull()
    expect(await query.queryFn()).toBeNull()
    await expect(query.queryFn()).rejects.toThrow('transport')
  })
})
