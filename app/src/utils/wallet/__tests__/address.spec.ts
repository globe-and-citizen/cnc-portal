import { describe, expect, it } from 'vitest'
import { getConnectedSigner } from '../address'
import { ref } from 'vue'

describe('wallet signing address', () => {
  it('requires both an active connection and the address returned by that connection', () => {
    const connection = { address: ref<string>(), isConnected: ref(true) }
    expect(() => getConnectedSigner(connection)).toThrow('Wallet not connected')
    connection.address.value = '0x1111111111111111111111111111111111111111'
    expect(getConnectedSigner(connection)).toBe(connection.address.value)
    connection.isConnected.value = false
    expect(() => getConnectedSigner(connection)).toThrow('Wallet not connected')
  })
})
