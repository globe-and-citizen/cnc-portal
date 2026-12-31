<template>
  <UCard data-test="my-approved-expenses">
    <template #header>My Approved Expense</template>
    <UTable :data="myExpenses" :columns="columns" :loading="isLoading">
      <template #action-cell="{ row: { original: row } }">
        <span v-if="row.status === 'unavailable'" data-test="expense-unavailable">
          Unavailable to spend
        </span>
        <TransferAction v-else :row="row" />
      </template>
      <template #status-cell="{ row: { original: row } }">
        <span>{{ row.status }}</span>
        <UBadge
          v-if="row.sourceGeneration === 'previous'"
          label="Previous version"
          color="warning"
          variant="soft"
          class="ml-2"
          data-test="previous-version-badge"
        />
        <UBadge
          v-if="row.sourceGeneration === 'previous' && row.sourceEnforcesDisabled === false"
          label="Disable unsupported"
          color="error"
          variant="soft"
          class="ml-2"
        />
      </template>
      <template #startDate-cell="{ row: { original: row } }">
        <span>{{ formatDateTime(fromUnix(Number(row.data.startDate))) }}</span>
      </template>
      <template #endDate-cell="{ row: { original: row } }">
        <span>{{ formatDateTime(fromUnix(Number(row.data.endDate))) }}</span>
      </template>
      <template #frequencyType-cell="{ row: { original: row } }">
        <span>
          {{
            row.data.frequencyType == 4
              ? getCustomFrequency(Number(row.data.customFrequency))
              : getFrequencyType(row.data.frequencyType)
          }}
        </span>
      </template>
      <template #amountTransferred-cell="{ row: { original: row } }">
        <span
          >{{ row.balances?.[1] ?? '—' }}/{{ row.data.amount }}
          {{ tokenSymbol(row.data.tokenAddress) }}</span
        >
      </template>
      <template #memo-cell="{ row: { original: row } }">
        <p class="line-clamp-2 max-w-xs text-sm" :title="row.memo ?? ''" data-test="approval-memo">
          {{ row.memo || '—' }}
        </p>
      </template>
      <template #empty>
        <div class="py-6 text-center text-sm text-gray-500" data-test="my-expenses-empty">
          You have no approved expenses yet.
        </div>
      </template>
    </UTable>
  </UCard>
</template>

<script setup lang="ts">
//#region Imports
import { formatDateTime, fromUnix } from '@/utils/format'
import { getCustomFrequency, getFrequencyType } from '@/utils/expenses/model'
import TransferAction from './TransferAction.vue'
import { computed } from 'vue'
import { getCurrentUserExpenses } from '@/utils/expenses/model'
import { tokenSymbol } from '@/utils/tokens/metadata'
import { useGetExpensesQuery } from '@/queries'
import { useTeamStore } from '@/stores'
import { useUserSession } from '@/composables/useUserSession'
//#endregion

const teamStore = useTeamStore()
const currentUserAddress = useUserSession().address

const { data: newExpenseData, isLoading } = useGetExpensesQuery({
  queryParams: { teamId: computed(() => teamStore.currentTeamId) }
})

const myExpenses = computed(() =>
  getCurrentUserExpenses(newExpenseData.value ?? [], currentUserAddress)
)

const columns = [
  {
    accessorKey: 'startDate',
    header: 'Start Date',
    enableSorting: true
  },
  {
    accessorKey: 'endDate',
    header: 'End Date',
    enableSorting: true
  },
  {
    accessorKey: 'frequencyType',
    header: 'Frequency',
    enableSorting: false
  },
  {
    accessorKey: 'amountTransferred',
    header: 'Max Amount',
    enableSorting: false
  },
  {
    accessorKey: 'memo',
    header: 'Memo',
    enableSorting: false
  },
  {
    accessorKey: 'status',
    header: 'Status',
    enableSorting: false
  },
  {
    accessorKey: 'action',
    header: 'Action',
    enableSorting: false
  }
]
</script>
