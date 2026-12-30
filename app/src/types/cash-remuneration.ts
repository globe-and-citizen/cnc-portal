import type { Address } from 'viem'
import type { User } from '@/types/user'

export type SupportedTokens = 'native' | 'usdc' | 'sher' | 'usdc.e'

export interface RatePerHour {
  type: SupportedTokens
  amount: number
}
export interface WageClaim {
  minutesWorked: number
  hourlyRate: number | bigint
  date: number
  employeeAddress: string
}
export interface Wage {
  id: number
  teamId: number
  userAddress: Address
  ratePerHour: RatePerHour[]
  overtimeRatePerHour?: RatePerHour[] | null
  maximumOvertimeHoursPerWeek?: number
  cashRatePerHour?: number //@deprecated use ratePerHour instead
  tokenRatePerHour?: number //@deprecated use ratePerHour instead
  usdcRatePerHour?: number //@deprecated use ratePerHour instead
  maximumHoursPerWeek: number
  maximumHoursPerDay?: number
  disabled: boolean
  nextWageId: number | null
  createdAt: string // ISO date string
  updatedAt: string // ISO date string
  user?: User
}

export interface Claim {
  id: number
  hoursWorked: number // legacy compatibility field; new claims store 0 here
  minutesWorked: number
  dayWorked: string // ISO date string
  memo: string
  fileAttachments?: FileAttachment[] | null // Files stored as JSON in database
  wageId: number
  wage: Wage
  createdAt: string // ISO date string
  updatedAt: string // ISO date string
}

export interface FileAttachment {
  fileType: string // MIME type (e.g., image/png, application/pdf)
  fileSize: number // Size in bytes
  fileKey: string // S3 storage key (unique identifier)
  fileUrl: string // Presigned download URL
}

export interface ClaimFormData {
  hoursWorked: string
  minutesWorked: string
  memo: string
  dayWorked: string
}

export interface ClaimSubmitPayload {
  minutesWorked: number
  memo: string
  dayWorked: string
  imageScreens?: string[] // Deprecated field kept for backwards compatibility
}

export interface WeeklyClaim {
  id: number
  // Ajout de 'disabled' pour refléter les états backend susceptibles de bloquer la soumission
  status: 'signed' | 'withdrawn' | 'pending' | 'disabled'
  weekStart: string // ISO date string
  data: {
    ownerAddress?: Address
    contractAddress?: Address
    chainId?: number
  }
  memberAddress: Address
  teamId: number
  signature: string | null
  /**
   * EIP-712 verifying contract address the signature was bound to. Set at
   * sign time and compared against the team's current CashRemunerationEIP712
   * to detect stale signatures after a contract redeploy. Null on legacy
   * rows signed before this column existed.
   */
  signedAgainstContractAddress: Address | null
  /** When the current signature was given; null when unsigned or unknown. */
  signedAt?: string | null // ISO date string
  /** When an earlier signature was last replaced, re-enabled or cleared; null when never. */
  approvalResetAt?: string | null // ISO date string
  /**
   * Free-form Markdown memo of the member's goals for the week. One per weekly
   * claim; null when no goals have been set. Upserted via PUT /weeklyclaim/goals.
   */
  weeklyGoals: string | null
  wageId: number
  createdAt: string // ISO date string
  updatedAt: string // ISO date string
  // hoursWorked: number // legacy compatibility field kept for existing UI paths
  minutesWorked: number
  wage: Wage
  claims: Claim[]
  member?: User
}

// --- Wage Form Types (used by SetMemberWageModal) ---

export type RateFormKey = 'hourlyRate' | 'hourlyRateUsdc' | 'hourlyRateToken'
export type RateToggleKey = 'nativeEnabled' | 'usdcEnabled' | 'sherEnabled'

export type RatePerHourWithEnabled = RatePerHour & { enabled: boolean }

export type WageWithForm = Omit<Wage, 'ratePerHour' | 'overtimeRatePerHour'> & {
  enableOvertimeRules: boolean
  ratePerHour: RatePerHourWithEnabled[]
  overtimeRatePerHour: RatePerHourWithEnabled[]
  maximumHoursPerDay: number
}
