<template>
  <UFormField
    name="memo"
    label="Memo (optional)"
    :hint="`${memo.length} / ${MEMO_MAX_LENGTH}`"
    :help="help"
    class="w-full"
  >
    <UTextarea
      v-model="memo"
      :rows="3"
      :maxlength="MEMO_MAX_LENGTH"
      placeholder="What is this for?"
      class="w-full"
      data-test="memo-input"
    />
  </UFormField>
</template>

<script setup lang="ts">
import { MEMO_MAX_LENGTH } from '@/queries/transactionMemo.queries'

withDefaults(
  defineProps<{
    /** Who sees the memo and where, shown under the field. */
    help?: string
  }>(),
  {
    help: 'Shown on this transaction in Accounting to team members. Saved by the portal, not on the blockchain.'
  }
)

const memo = defineModel<string>({ required: true })
</script>
