import {
  adCampaignManagerAbi,
  bankAbi,
  boardOfDirectorsAbi,
  cashRemunerationEip712Abi,
  electionsAbi,
  expenseAccountEip712Abi,
  fixedReturnAbi,
  investorAbi,
  proposalsAbi,
  safeDepositRouterAbi,
  vestingAbi
} from '@/artifacts/abi/generated'
import type { Abi } from 'viem'
import { SAFE_VERSION } from '@/types/safe'
import { formatNumber } from '@/utils/format'
import { getSafeSingletonDeployment } from '@safe-global/safe-deployments'
import { votingAbi } from '@/artifacts/abi/V2/generated'

export interface DecodedParam {
  name: string
  type: string
  display: string
  isAddress: boolean
}

export interface DecodedInputData {
  functionName: string
  params: DecodedParam[]
}

// Keyed by `TeamContract.type`. Teams on legacy Officer generations still carry
// the 'InvestorV1' type, so both keys must resolve — decoding a legacy call with
// the current ABI is fine, since the selectors they share are unchanged and the
// v2-only ones simply never appear in a legacy transaction.
const safeAbi = (getSafeSingletonDeployment({ version: SAFE_VERSION })?.abi ?? []) as Abi

export const CONTRACT_ABI_MAP: Record<string, Abi> = {
  Bank: bankAbi,
  BoardOfDirectors: boardOfDirectorsAbi,
  Investor: investorAbi,
  InvestorV1: investorAbi,
  ExpenseAccountEIP712: expenseAccountEip712Abi,
  CashRemunerationEIP712: cashRemunerationEip712Abi,
  SafeDepositRouter: safeDepositRouterAbi,
  Safe: safeAbi,
  Elections: electionsAbi,
  Proposals: proposalsAbi,
  Voting: votingAbi,
  Campaign: adCampaignManagerAbi,
  FixedReturn: fixedReturnAbi,
  Vesting: vestingAbi
}

export const formatDecodedValue = (
  type: string,
  value: unknown
): { display: string; isAddress: boolean } => {
  if (value === null || value === undefined) return { display: '-', isAddress: false }
  if (type === 'address') {
    return typeof value === 'string'
      ? { display: value, isAddress: true }
      : { display: '-', isAddress: false }
  }
  if (typeof value === 'bigint')
    return { display: formatNumber(value.toString()), isAddress: false }
  if (Array.isArray(value)) {
    const innerType = type.replace(/\[\d*\]$/, '')
    const items = value.map((v) => formatDecodedValue(innerType, v).display)
    return { display: `[${items.join(', ')}]`, isAddress: false }
  }
  if (typeof value === 'object') {
    try {
      const filtered = Object.fromEntries(
        Object.entries(value as Record<string, unknown>).filter(([k]) => isNaN(Number(k)))
      )
      const serialized = JSON.stringify(filtered, (_k, v) =>
        typeof v === 'bigint' ? formatNumber(v.toString()) : v
      )
      return { display: serialized ?? '-', isAddress: false }
    } catch {
      return { display: '-', isAddress: false }
    }
  }
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'symbol'
  ) {
    return { display: String(value), isAddress: false }
  }
  return { display: '-', isAddress: false }
}
