import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getExpenseAccountOwner } from '../expenseAccountUtil';

const { findFirst, readContract } = vi.hoisted(() => ({
  findFirst: vi.fn(),
  readContract: vi.fn(),
}));
vi.mock('..', () => ({ prisma: { teamContract: { findFirst } } }));
vi.mock('../viem.config', () => ({ default: { readContract } }));

describe('getExpenseAccountOwner', () => {
  beforeEach(() => {
    findFirst.mockReset();
    readContract.mockReset();
  });

  it('reads ownership on the current officer’s expense account', async () => {
    const address = '0x1111111111111111111111111111111111111111';
    const owner = '0x2222222222222222222222222222222222222222';
    findFirst.mockResolvedValue({ address });
    readContract.mockResolvedValue(owner);

    await expect(getExpenseAccountOwner(5)).resolves.toBe(owner);
    expect(findFirst).toHaveBeenCalledWith({
      where: { teamId: 5, type: 'ExpenseAccountEIP712', officer: { nextOfficer: { is: null } } },
    });
    expect(readContract).toHaveBeenCalledWith(
      expect.objectContaining({ address, functionName: 'owner' })
    );
  });

  it.each([null, { address: 'invalid' }])(
    'returns null without an eligible contract %j',
    async (contract) => {
      findFirst.mockResolvedValue(contract);
      await expect(getExpenseAccountOwner(5)).resolves.toBeNull();
      expect(readContract).not.toHaveBeenCalled();
    }
  );

  it('returns null when the contract read fails', async () => {
    findFirst.mockResolvedValue({ address: '0x1111111111111111111111111111111111111111' });
    readContract.mockRejectedValue(new Error('unavailable'));
    await expect(getExpenseAccountOwner(5)).resolves.toBeNull();
  });
});
