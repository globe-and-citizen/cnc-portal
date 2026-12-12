import { useTeamStore, useUserDataStore } from '@/stores'

const sameAddress = (a: string | null | undefined, b: string | null | undefined): boolean =>
  !!a && !!b && a.toLowerCase() === b.toLowerCase()

/**
 * Who may write a transaction memo in the current team: the owner, or the member
 * who sent the transaction. The API enforces the same rule.
 */
export function useTransactionMemoPermission() {
  const teamStore = useTeamStore()
  const userStore = useUserDataStore()

  function canWriteMemo(senderAddress?: string): boolean {
    const me = userStore.address
    return sameAddress(me, teamStore.currentTeam?.ownerAddress) || sameAddress(me, senderAddress)
  }

  return { canWriteMemo }
}
