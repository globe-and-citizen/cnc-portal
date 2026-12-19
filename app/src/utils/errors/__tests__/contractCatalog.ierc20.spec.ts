import { describe, expect, it } from 'vitest'
import { resolveRevertMessage } from '../contractCatalog'

// Split out from contractCatalog.spec.ts, which is already at the repo's
// max-lines limit. Covers IERC20Errors (OZ v5's ERC20.sol) — bubbled
// unchanged through `SafeERC20.safeTransferFrom`, so any contract moving an
// ERC-20 (Bank.depositToken included) can surface these directly.
describe('resolveRevertMessage — IERC20Errors', () => {
  it('formats ERC20InsufficientBalance (sender, balance, needed)', () => {
    expect(resolveRevertMessage('ERC20InsufficientBalance', ['0xOWNER', 50n, 80n])).toBe(
      'Insufficient token balance — needs 80, only 50 available'
    )
  })

  it('formats ERC20InsufficientAllowance (spender, allowance, needed)', () => {
    expect(resolveRevertMessage('ERC20InsufficientAllowance', ['0xSPENDER', 10n, 25n])).toBe(
      'Token allowance too low — needs 25, only 10 approved'
    )
  })

  it('preserves uint256 precision and zero allowance', () => {
    const maxUint256 = 2n ** 256n - 1n
    expect(resolveRevertMessage('ERC20InsufficientAllowance', ['0xSPENDER', 0, maxUint256])).toBe(
      `Token allowance too low — needs ${maxUint256.toString()}, only 0 approved`
    )
  })

  it('retains the usable detail when the other amount is missing or invalid', () => {
    expect(resolveRevertMessage('ERC20InsufficientBalance', ['0xOWNER', '9007199254740993'])).toBe(
      'Insufficient token balance — only 9007199254740993 available'
    )
    expect(
      resolveRevertMessage('ERC20InsufficientAllowance', [
        '0xSPENDER',
        Number.MAX_SAFE_INTEGER + 1,
        80n
      ])
    ).toBe('Token allowance too low — needs 80')
  })

  it('resolves the plain-string IERC20Errors entries', () => {
    expect(resolveRevertMessage('ERC20InvalidSender', ['0xZERO'])).toBe('Invalid token sender')
    expect(resolveRevertMessage('ERC20InvalidReceiver', ['0xZERO'])).toBe('Invalid token recipient')
  })
})
