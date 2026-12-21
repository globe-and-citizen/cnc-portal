<template>
  <UCard class="w-full">
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <span class="bg-muted text-muted flex size-7 items-center justify-center rounded-lg">
            <UIcon name="i-heroicons-tag" class="size-4.5" />
          </span>
          <span class="text-[15px] font-semibold">Journal account assignments</span>
          <UBadge
            color="primary"
            variant="subtle"
            :label="`${view.entryCount} journal ${view.entryCount === 1 ? 'entry' : 'entries'}`"
            data-test="assignment-count"
          />
        </div>
        <DatePicker v-model="period" mode="range" :storage-key="periodStorageKey" />
      </div>
      <p class="text-muted mt-2 text-sm">
        Review the journal lines for external Bank and Safe withdrawals, including any fees.
        <span v-if="isOwner">You can assign the counter-account of an individual withdrawal.</span>
        <span v-else>Only the company owner can change an account assignment.</span>
      </p>
    </template>

    <div
      v-if="accounting.status.isLoading.value"
      class="text-muted py-10 text-center text-sm"
      data-test="assignment-loading"
    >
      Loading journal entries…
    </div>
    <div
      v-else-if="!view.entryCount"
      class="text-muted py-10 text-center text-sm"
      data-test="assignment-empty"
    >
      {{
        dateSelected
          ? 'No eligible external Bank or Safe withdrawals in this period.'
          : 'No eligible external Bank or Safe withdrawals to assign yet.'
      }}
    </div>

    <UTable v-else :data="view.rows" :columns="columns" data-test="account-assignment-table">
      <template #date-cell="{ row: { original: row } }">
        <span class="text-muted text-sm whitespace-nowrap tabular-nums">{{ row.date }}</span>
      </template>

      <template #transaction-cell="{ row: { original: row } }">
        <span v-if="row.isFirst" class="text-sm font-medium">{{ row.label }}</span>
      </template>

      <template #txHash-cell="{ row: { original: row } }">
        <a
          v-if="row.isFirst && row.txHash && NETWORK.blockExplorerUrl"
          :href="`${NETWORK.blockExplorerUrl.replace(/\/$/, '')}/tx/${row.txHash}`"
          :title="row.txHash"
          :aria-label="`Open transaction ${row.txHash} in block explorer`"
          target="_blank"
          rel="noopener noreferrer"
          class="text-muted hover:text-primary font-mono text-xs underline decoration-dotted underline-offset-4"
          data-test="assignment-tx-hash"
        >
          {{ formatTxHash(row.txHash) }}
        </a>
        <span v-else-if="row.isFirst" class="text-muted font-mono text-xs">
          {{ row.txHash ? formatTxHash(row.txHash) : '—' }}
        </span>
      </template>

      <template #account-cell="{ row: { original: row } }">
        <span class="text-sm" :title="row.accountInstance" data-test="assignment-account">
          {{ row.accountLabel ?? row.account }}
        </span>
      </template>

      <template #currency-cell="{ row: { original: row } }">
        <span class="text-muted text-sm">{{ row.currency }}</span>
      </template>

      <template #dr-header><span class="block text-right">Debit (USD)</span></template>
      <template #dr-cell="{ row: { original: row } }">
        <span class="block text-right text-sm tabular-nums" data-test="assignment-debit">{{
          row.dr
        }}</span>
      </template>

      <template #cr-header><span class="block text-right">Credit (USD)</span></template>
      <template #cr-cell="{ row: { original: row } }">
        <span class="block text-right text-sm tabular-nums" data-test="assignment-credit">{{
          row.cr
        }}</span>
      </template>

      <template #assignment-cell="{ row: { original: row } }">
        <template v-if="row.isFirst">
          <LedgerAccountAssignmentCell
            v-if="isOwner && row.target"
            :key="row.target.journalEntryId"
            :target="row.target"
            :team-id="teamId"
          />
          <div v-else class="text-muted flex flex-col gap-1 text-xs">
            <span v-if="row.reviewRequired" data-test="assignment-readonly">
              {{ COMBINED_MOVEMENTS_NOTE }}
            </span>
            <span>{{ row.savedDecision ?? DEFAULT_ASSIGNMENT }}</span>
          </div>
        </template>
      </template>
    </UTable>
  </UCard>
</template>

<script setup lang="ts">
import {
  ACCOUNT_ASSIGNMENT_COLUMNS,
  COMBINED_MOVEMENTS_NOTE,
  DEFAULT_ASSIGNMENT,
  type JournalAccountAssignmentRow,
  presentJournalAccountAssignments
} from '@/utils/accounting/journalAccountAssignmentPresenter'
import { type Range, defaultValueForMode, isAllTimeRange } from '@/utils/dates/picker'
import { computed, ref } from 'vue'
import DatePicker from '@/components/ui/DatePicker.vue'
import LedgerAccountAssignmentCell from '@/components/sections/AccountingView/LedgerAccountAssignmentCell.vue'
import { NETWORK } from '@/constant'
import type { TableColumn } from '@nuxt/ui'
import { formatTxHash } from '@/utils/format'
import { useAccountingContext } from '@/composables/accounting/useAccountingContext'
import { useGetTeamQuery } from '@/queries/team.queries'
import { useRoute } from 'vue-router'
import { useUserSession } from '@/composables/useUserSession'

const accounting = useAccountingContext()
const route = useRoute()
const teamId = computed(() => (route.params.id as string) ?? '')
const team = useGetTeamQuery({ pathParams: { teamId } })
const userSession = useUserSession()
const isOwner = computed(() => {
  const owner = team.data.value?.ownerAddress
  const me = userSession.address
  return !!owner && !!me && owner.toLowerCase() === me.toLowerCase()
})

/** Reporting period (range mode), "All time" by default and remembered per team. */
const period = ref<Range>(defaultValueForMode('range') as Range)
const periodStorageKey = `cnc-accounting-${teamId.value}-assignments-period`
const dateSelected = computed(() => !isAllTimeRange(period.value))

const view = computed(() =>
  presentJournalAccountAssignments(accounting.journal.value, period.value.start, period.value.end)
)

const columns: TableColumn<JournalAccountAssignmentRow>[] = ACCOUNT_ASSIGNMENT_COLUMNS.map(
  ({ value, label }) => ({ id: value, header: label })
)
</script>
