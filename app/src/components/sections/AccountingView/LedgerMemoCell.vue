<template>
  <UPopover v-if="editable" v-model:open="open" :content="{ align: 'start' }">
    <button
      v-if="memo"
      type="button"
      class="group hover:bg-elevated focus-visible:ring-primary -mx-1.5 flex items-start gap-1.5 rounded-md px-1.5 py-0.5 text-left text-sm focus-visible:ring-2 focus-visible:outline-none"
      aria-label="Edit memo"
      data-test="ledger-memo-edit"
    >
      <span class="whitespace-pre-line">{{ memo }}</span>
      <UIcon
        name="i-heroicons-pencil-square"
        class="text-muted mt-0.5 size-4 shrink-0 opacity-60 group-hover:opacity-100"
      />
    </button>
    <UButton
      v-else
      color="neutral"
      variant="outline"
      size="xs"
      leading-icon="i-heroicons-plus"
      class="border-dashed"
      data-test="ledger-memo-add"
    >
      Add memo
    </UButton>

    <template #content>
      <div class="flex w-80 flex-col gap-3 p-3">
        <div class="flex items-center justify-between text-xs">
          <span class="font-medium">Memo</span>
          <span class="text-muted">{{ draft.length }} / {{ MEMO_MAX_LENGTH }}</span>
        </div>
        <UTextarea
          v-model="draft"
          :rows="3"
          :maxlength="MEMO_MAX_LENGTH"
          placeholder="What is this for?"
          size="sm"
          autofocus
          :disabled="busy"
          data-test="ledger-memo-input"
        />
        <div class="flex items-center justify-between gap-2">
          <UButton
            v-if="memo"
            color="error"
            variant="ghost"
            size="xs"
            :loading="remove.isPending.value"
            :disabled="busy"
            data-test="ledger-memo-remove"
            @click="removeMemo"
          >
            Remove memo
          </UButton>
          <span v-else />
          <UButton
            color="primary"
            size="xs"
            :loading="upsert.isPending.value"
            :disabled="!draft.trim() || busy"
            data-test="ledger-memo-save"
            @click="saveMemo"
          >
            Save
          </UButton>
        </div>
      </div>
    </template>
  </UPopover>
  <span v-else-if="memo" class="text-sm whitespace-pre-line" data-test="ledger-memo-text">
    {{ memo }}
  </span>
</template>

<script setup lang="ts">
import {
  MEMO_MAX_LENGTH,
  useDeleteTransactionMemoMutation,
  useUpsertTransactionMemoMutation
} from '@/queries/transactionMemo.queries'
import { computed, ref, watch } from 'vue'
import type { TransactionMemoTarget } from '@/utils/accounting/transactionMemo'
import { useTeamStore } from '@/stores'
import { useToast } from '@nuxt/ui/composables'
import { useUserSession } from '@/composables/useUserSession'

const props = defineProps<{
  memo?: string
  /** Present when the memo can be written from Accounting. */
  target?: TransactionMemoTarget
}>()

const toast = useToast()
const teamStore = useTeamStore()
const userSession = useUserSession()

const open = ref(false)
const draft = ref(props.memo ?? '')
watch(open, (isOpen) => {
  if (isOpen) draft.value = props.memo ?? ''
})

const isSameAddress = (a?: string | null, b?: string | null) =>
  !!a && !!b && a.toLowerCase() === b.toLowerCase()

/** The owner and the member who sent the transaction may write its memo; the API enforces the same rule. */
const editable = computed(
  () =>
    !!props.target &&
    (isSameAddress(userSession.address, teamStore.currentTeam?.ownerAddress) ||
      isSameAddress(userSession.address, props.target.senderAddress))
)

const upsert = useUpsertTransactionMemoMutation()
const remove = useDeleteTransactionMemoMutation()
const busy = computed(() => upsert.isPending.value || remove.isPending.value)

function saveMemo(): void {
  const teamId = teamStore.currentTeamId
  if (!props.target || !teamId || busy.value) return
  upsert.mutate(
    { body: { teamId, txHash: props.target.txHash, memo: draft.value.trim() } },
    {
      onSuccess: () => {
        open.value = false
        toast.add({ title: 'Memo saved', color: 'success' })
      },
      onError: () => toast.add({ title: 'Could not save the memo', color: 'error' })
    }
  )
}

function removeMemo(): void {
  const teamId = teamStore.currentTeamId
  if (!props.target || !teamId || busy.value) return
  remove.mutate(
    { queryParams: { teamId, txHash: props.target.txHash } },
    {
      onSuccess: () => {
        open.value = false
        toast.add({ title: 'Memo removed', color: 'success' })
      },
      onError: () => toast.add({ title: 'Could not remove the memo', color: 'error' })
    }
  )
}
</script>
