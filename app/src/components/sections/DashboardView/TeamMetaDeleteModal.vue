<template>
  <UModal
    v-model:open="open"
    title="Confirmation"
    description="This action cannot be undone. Please confirm that you want to permanently delete this company."
  >
    <template v-if="withTrigger" #default>
      <UButton
        size="sm"
        color="error"
        icon="i-lucide-trash"
        label="Delete"
        data-test="team-meta-delete-open"
      />
    </template>
    <template #body>
      <UAlert
        v-if="deleteTeamError"
        color="error"
        variant="soft"
        :description="getAxiosErrorMessage(deleteTeamError, 'Failed to delete company')"
        class="mb-4"
      />
      <p>
        Are you sure you want to delete the company
        <span class="font-bold">{{ currentTeam?.name }}</span>?
      </p>
      <div class="mt-4 flex justify-center gap-2">
        <UButton
          color="error"
          data-test="delete-team-button"
          :loading="teamIsDeleting"
          :disabled="teamIsDeleting"
          label="Delete"
          @click="deleteTeam()"
        />
        <UButton color="primary" variant="outline" label="Cancel" @click="open = false" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import type { Team } from '@/types/team'
import { getAxiosErrorMessage } from '@/utils/errors/http'
import { log } from '@/lib/logging'
import { useDeleteTeamMutation } from '@/queries/team.queries'
import { useRouter } from 'vue-router'
import { useTeamStore } from '@/stores'

const props = withDefaults(
  defineProps<{
    currentTeam: Team | null | undefined
    /**
     * Team to act on when it is not the one the dashboard has open — the teams
     * list drives this modal per card, where `teamStore.currentTeamId` is stale.
     */
    teamId?: string | number | null
    /** Clear it when the parent opens the modal itself and owns the trigger. */
    withTrigger?: boolean
  }>(),
  { teamId: null, withTrigger: true }
)

const open = defineModel<boolean>('open', { default: false })
const teamStore = useTeamStore()
const router = useRouter()
const toast = useToast()

const {
  mutate: deleteTeamMutate,
  isPending: teamIsDeleting,
  error: deleteTeamError
} = useDeleteTeamMutation()

function getRequiredTeamId(): string | null {
  const teamId = props.teamId ?? teamStore.currentTeamId
  if (!teamId) {
    toast.add({ title: 'Company ID is required', color: 'error' })
    return null
  }
  return String(teamId)
}

function deleteTeam() {
  const teamId = getRequiredTeamId()
  if (!teamId) return
  deleteTeamMutate(
    { pathParams: { teamId } },
    {
      onSuccess: () => {
        toast.add({ title: 'Company deleted successfully', color: 'success' })
        open.value = false
        void router.push('/teams').catch((error: unknown) => {
          log.error('Failed to navigate after company deletion', error)
        })
      }
    }
  )
}
</script>
