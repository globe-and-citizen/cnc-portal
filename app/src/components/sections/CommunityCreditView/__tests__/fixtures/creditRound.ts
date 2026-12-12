import type { CreditRound } from '@/types'

export function creditRound(overrides: Partial<CreditRound> = {}): CreditRound {
  return {
    id: '1',
    name: 'Bridge round',
    token: 'USDC',
    target: 1000,
    raised: 400,
    totalRepaid: 0,
    rate: 5,
    period: 1440,
    termLabel: '1 day',
    status: 'open',
    fundable: true,
    opened: 'Jul 1',
    deadline: 'Jul 4',
    maturity: 'Jul 5',
    restricted: false,
    cap: null,
    desc: 'Working capital',
    lenders: [],
    ...overrides
  }
}
