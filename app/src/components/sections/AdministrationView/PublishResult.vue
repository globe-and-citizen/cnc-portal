<template>
  <UTooltip :text="tooltip">
    <UButton
      color="primary"
      size="md"
      :loading="isPending"
      :disabled="isPublishDisabled"
      data-test="publish-results-button"
      label="Publish Results"
      @click="handlePublishResults(electionId)"
    />
  </UTooltip>
</template>
<script lang="ts" setup>
import { classifyError } from '@/utils/errors/classifyContractError'
import { computed } from 'vue'
import { log } from '@/lib/logging'
import { useElectionsPublishResults } from '@/composables/elections'
import { useTeamWriteGuard } from '@/composables/useTeamWriteGuard'
import { useToast } from '@nuxt/ui/composables'

const { isWriteDisabled, archivedTooltip } = useTeamWriteGuard()

const toast = useToast()
const { mutateAsync: publishResults, isPending } = useElectionsPublishResults()
const {
  electionId,
  disabled = false,
  disabledReason = undefined
} = defineProps<{
  electionId: number
  // Set by the caller when this viewer may not publish — the reason is shown
  // instead of leaving a dead button with no explanation.
  disabled?: boolean
  disabledReason?: string
}>()

const isPublishDisabled = computed(() => isWriteDisabled.value || disabled)

const tooltip = computed(() => {
  if (archivedTooltip.value) return archivedTooltip.value
  if (disabled) return disabledReason
  return undefined
})

/**
 * No gas pre-flight here: the write layer simulates before sending, so a
 * refusal is reported once, classified, from one place.
 */
const handlePublishResults = async (electionId: number) => {
  if (isPublishDisabled.value) return

  try {
    await publishResults({ args: [BigInt(electionId)] })
    toast.add({ title: 'Election results published successfully!', color: 'success' })
  } catch (error) {
    log.error('Error publishing results:', error)
    const classified = classifyError(error, { contract: 'Elections' })
    if (classified.category === 'user_rejected') return
    toast.add({ title: classified.userMessage, color: 'error' })
  }
}
</script>
