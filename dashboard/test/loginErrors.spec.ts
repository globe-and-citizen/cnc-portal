import { BaseError, SwitchChainError, HttpRequestError, UserRejectedRequestError } from 'viem'
import { describe, expect, it } from 'vitest'
import { parseLoginError } from '~/utils/loginError'

describe('login error classification', () => {
  it.each([
    { error: new UserRejectedRequestError(new Error('declined')), category: 'user_rejected', message: 'cancelled' },
    { error: { cause: { cause: { code: 4001 } } }, category: 'user_rejected', message: 'cancelled' },
    { error: new SwitchChainError(new Error('unavailable')), category: 'chain', message: 'Wrong network' },
    { error: { name: 'ChainMismatchError' }, category: 'chain', message: 'Wrong network' },
    { error: new HttpRequestError({ url: 'https://rpc.invalid' }), category: 'network', message: 'Network error' },
    { error: { name: 'FetchError', response: { status: 401 }, data: { error: 'Expired' } }, category: 'backend', message: 'Expired' },
    { error: { name: 'FetchError', statusCode: 403, data: { message: 'Access refused' } }, category: 'backend', message: 'Access refused' },
    { error: { name: 'FetchError', statusCode: 422 }, category: 'backend', message: '422' },
    { error: { name: 'FetchError', statusCode: 503 }, category: 'backend', message: 'Server error' },
    { error: new BaseError('No signer'), category: 'unknown', message: 'No signer' },
    { error: new Error('Try again later'), category: 'unknown', message: 'Try again later' },
    { error: new BaseError(''), category: 'unknown', message: new BaseError('').message },
    { error: null, category: 'unknown', message: 'unexpected' }
  ])('reports $category errors with the message "$message"', ({ error, category, message }) => {
    const parsed = parseLoginError(error)
    expect(parsed.category).toBe(category)
    expect(parsed.message).toContain(message)
  })
})
