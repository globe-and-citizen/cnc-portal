import { describe, expect, it } from 'vitest'
import { formatDecodedValue } from '../abiDecode'

describe('formatDecodedValue', () => {
  it('renders decoded address arrays and tuple values', () => {
    expect(formatDecodedValue('address[]', ['0xabc', '0xdef'])).toEqual({
      display: '[0xabc, 0xdef]',
      isAddress: false
    })
    expect(formatDecodedValue('tuple', { owner: '0xabc', amount: 1000n })).toEqual({
      display: '{"owner":"0xabc","amount":"1,000"}',
      isAddress: false
    })
  })

  it('does not present an invalid address value as an address', () => {
    expect(formatDecodedValue('address', { address: '0xabc' })).toEqual({
      display: '-',
      isAddress: false
    })
  })
})
