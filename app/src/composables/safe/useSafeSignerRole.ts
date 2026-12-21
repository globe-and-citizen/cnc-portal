import { type Ref, computed } from 'vue'
import type { SafeInfo } from '@/types/safe'
import { useUserSession } from '@/composables/useUserSession'

/** Whether the connected wallet is one of the Safe's signers. */
export function useSafeSignerRole(safeInfo: Ref<SafeInfo | undefined>) {
  const userSession = useUserSession()

  const isConnectedUserOwner = computed(() => {
    const address = userSession.address?.toLowerCase()
    if (!address || !safeInfo.value?.owners?.length) return false
    return safeInfo.value.owners.some((owner) => owner.toLowerCase() === address)
  })

  return { isConnectedUserOwner }
}
