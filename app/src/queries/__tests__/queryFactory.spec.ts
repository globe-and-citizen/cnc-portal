import { describe, expect, it } from 'vitest'
import { buildEndpoint } from '../queryFactory'
import { ref } from 'vue'

describe('buildEndpoint', () => {
  it('unwraps reactive scalar path parameters without changing their value', () => {
    const id = ref(0)
    const address = '0x1234567890123456789012345678901234567890'

    expect(
      buildEndpoint('teams/{id}/members/{address}', {
        pathParams: { id, address: () => address }
      })
    ).toBe(`teams/0/members/${address}`)

    id.value = 42
    expect(buildEndpoint('teams/{id}', { pathParams: { id } })).toBe('teams/42')
  })

  it('preserves nullish values and exact large integer paths', () => {
    expect(
      buildEndpoint('teams/{id}/claims/{claim}', { pathParams: { id: null, claim: undefined } })
    ).toBe('teams//claims/')
    expect(buildEndpoint('teams/{id}', { pathParams: { id: 9007199254740993n } })).toBe(
      'teams/9007199254740993'
    )
  })

  it('rejects an object instead of constructing an unintended URL', () => {
    expect(() => buildEndpoint('teams/{id}', { pathParams: { id: { value: 1 } } })).toThrow(
      'Path parameter "id" must be a scalar value'
    )
  })

  it('leaves function endpoints responsible for building their own paths', () => {
    const params = { pathParams: { id: 42 } }
    expect(buildEndpoint((value) => `teams/${value.pathParams.id}`, params)).toBe('teams/42')
  })
})
