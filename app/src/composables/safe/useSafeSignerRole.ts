import { type Ref, computed } from 'vue'
import type { SafeInfo } from '@/types/safe'
import { useSession } from '@/composables/useSession'

/** Whether the connected wallet is one of the Safe's signers. */
export function useSafeSignerRole(safeInfo: Ref<SafeInfo | undefined>) {
  const session = useSession()

  const isConnectedUserOwner = computed(() => {
    const address = session.address?.toLowerCase()
    if (!address || !safeInfo.value?.owners?.length) return false
    return safeInfo.value.owners.some((owner) => owner.toLowerCase() === address)
  })

  return { isConnectedUserOwner }
}
