<template>
  <p class="mb-4 text-sm text-gray-500">
    Review the spending limits for
    <span class="font-semibold text-gray-800 dark:text-gray-200">{{
      budgetLimit.approvedAddress
    }}</span>
    before signing.
  </p>

  <div class="flex flex-col gap-2 text-sm">
    <div class="flex justify-between">
      <span class="text-gray-500">Max Amount</span>
      <span class="font-semibold"
        >{{ budgetLimit.amount }} {{ tokenSymbol(budgetLimit.tokenAddress) }}</span
      >
    </div>
    <div class="flex justify-between">
      <span class="text-gray-500">Frequency</span>
      <span class="font-semibold">{{ getFrequencyType(budgetLimit.frequencyType) }}</span>
    </div>
    <div v-if="budgetLimit.startDate" class="flex justify-between">
      <span class="text-gray-500">Start Date</span>
      <span class="font-semibold">{{ formatDateTime(fromUnix(budgetLimit.startDate)) }}</span>
    </div>
    <div v-if="budgetLimit.endDate" class="flex justify-between">
      <span class="text-gray-500">End Date</span>
      <span class="font-semibold">{{ formatDateTime(fromUnix(budgetLimit.endDate)) }}</span>
    </div>
    <div v-if="memo" class="flex justify-between gap-4">
      <span class="text-gray-500">Memo</span>
      <span class="text-right font-semibold whitespace-pre-line" data-test="approval-memo">{{
        memo
      }}</span>
    </div>
  </div>

  <USeparator class="my-4" />

  <div class="flex justify-between">
    <UButton
      color="error"
      variant="outline"
      :disabled="loading"
      data-test="cancel-button"
      label="Cancel"
      @click="$emit('close')"
    />
    <UButton
      :disabled="loading"
      :loading="loading"
      color="primary"
      data-test="approve-button"
      label="Sign & Approve"
      @click="$emit('submit', budgetLimit)"
    />
  </div>
</template>
<script setup lang="ts">
import { formatDateTime, fromUnix } from '@/utils/format'
import type { BudgetLimit } from '@/types'
import { getFrequencyType } from '@/utils/expenses/model'
import { tokenSymbol } from '@/utils/tokens/metadata'

defineEmits(['submit', 'close'])

defineProps<{
  budgetLimit: BudgetLimit
  loading: boolean
  memo?: string
}>()
</script>
