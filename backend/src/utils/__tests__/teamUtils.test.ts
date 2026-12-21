import { describe, it, expect } from 'vitest';
import { isUserPartOfTheTeam } from '../teamUtils';

describe('isUserPartOfTheTeam', () => {
  const mockMembers = [
    { address: '0x123', name: 'Alice' },
    { address: '0x456', name: 'Bob' },
    { address: '0x789', name: null },
  ];

  it.each([
    [mockMembers, '0x456', true],
    [mockMembers, '0x999', false],
    [[], '0x123', false],
  ])('checks membership of %s for %s', (members, address, expected) => {
    expect(isUserPartOfTheTeam(members, address)).toBe(expected);
  });

  it('is case-sensitive based on current implementation', () => {
    const members = [{ address: '0xabc' }];
    expect(isUserPartOfTheTeam(members, '0xabc')).toBe(true);
    expect(isUserPartOfTheTeam(members, '0xABC')).toBe(false);
  });
});
