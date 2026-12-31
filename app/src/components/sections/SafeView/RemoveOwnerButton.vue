<template>
  <UButton
    size="sm"
    color="error"
    variant="outline"
    :disabled="isDisabled"
    :loading="isUpdating"
    data-test="remove-owner-button"
    class="flex items-center gap-1"
    @click="handleRemove"
  >
    <IconifyIcon icon="heroicons:trash" class="h-4 w-4" />
  </UButton>
</template>

<script setup lang="ts">
import { type Address } from 'viem'
import { Icon as IconifyIcon } from '@iconify/vue'
import { computed } from 'vue'
import { log } from '@/lib/logging'

import { useChainId } from '@wagmi/vue'
import { useUpdateSafeOwnersMutation } from '@/queries/safe.mutations'
import { useUserSession } from '@/composables/useUserSession'

interface Props {
  ownerAddress: string
  safeAddress: Address
  totalOwners: number
  threshold: number
  isConnectedUserOwner: boolean
}

const props = defineProps<Props>()

const toast = useToast()
const chainId = useChainId()
const userSession = useUserSession()
const { mutate: updateOwners, isPending: isUpdating } = useUpdateSafeOwnersMutation()

const isCurrentUserAddress = computed(() => {
  return userSession.address?.toLowerCase() === props.ownerAddress.toLowerCase()
})

const isDisabled = computed(() => {
  return (
    props.totalOwners <= 1 ||
    isUpdating.value ||
    !props.isConnectedUserOwner ||
    isCurrentUserAddress.value ||
    props.totalOwners <= props.threshold
  )
})

// Methods
const handleRemove = () => {
  if (props.totalOwners <= 1) {
    return
  }

  if (isCurrentUserAddress.value) {
    return
  }

  updateOwners(
    {
      pathParams: { safeAddress: props.safeAddress },
      queryParams: { chainId: chainId.value },
      body: {
        ownersToRemove: [props.ownerAddress],
        shouldPropose: props.threshold >= 2
      }
    },
    {
      onSuccess: () => {
        const message =
          props.threshold >= 2
            ? 'Owner removal proposal submitted successfully'
            : 'Owner removed successfully'
        toast.add({ title: 'Success', description: message, color: 'success' })
      },
      onError: (error) => {
        log.error('Failed to remove owner:', error)
        const message =
          error instanceof Error && error.message.includes('User rejected')
            ? 'Transaction approval rejected'
            : 'Failed to remove owner'
        toast.add({ title: 'Error', description: message, color: 'error' })
      }
    }
  )
}
</script>
