/** One member-written note on a team transaction, as returned by the Accounting API. */
export interface TransactionMemoRecord {
  id: number
  teamId: number
  /** Lowercase transaction hash and JournalEntry identity. */
  txHash: string
  memo: string
  /** Last writer of the memo. */
  authorAddress: string | null
  createdAt: string
  updatedAt: string
  author?: {
    name: string | null
    address: string
    imageUrl: string | null
  } | null
}
