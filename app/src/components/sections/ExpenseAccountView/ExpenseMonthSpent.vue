<template>
  <OverviewCard
    :title="totalMonthlySpentAmount"
    subtitle="Month Spent"
    variant="warning"
    :card-icon="cartIcon"
    :loading="loading"
  >
    <TrendIndicator :change="spendingChange" period="last month" />
  </OverviewCard>
</template>
<script setup lang="ts">
import { computed, watch } from 'vue'
import { formatUnits, zeroAddress } from 'viem'
import { percentChange, sumFiatValues, valueTokenAmount } from '@/utils/currency/valuation'
import { useCurrencyStore, useTeamStore } from '@/stores'
import OverviewCard from '@/components/ui/OverviewCard.vue'
import { SUPPORTED_TOKENS } from '@/constant'
import TrendIndicator from '@/components/ui/TrendIndicator.vue'
import cartIcon from '@/assets/cart.svg'
import { formatCurrencyShort } from '@/utils/currency/display'
import { log } from '@/lib/logging'
import { useExpenseEventsViaLogs } from '@/composables/expense/useExpenseEventsViaLogs'

const teamStore = useTeamStore()
const toast = useToast()
const currencyStore = useCurrencyStore()
const contractAddress = computed(() => teamStore.getContractAddressByType('ExpenseAccountEIP712'))

const now = new Date()
const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime() / 1000
const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getTime() / 1000
const startOfPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime() / 1000
const endOfPrevMonth = new Date(now.getFullYear(), now.getMonth(), 0).getTime() / 1000

// Derive monthly spend from RPC-sourced Expense events. Transfers out = native
// (tokenAddress = zeroAddress) + token.
const { data: expenseEvents, isPending: loading, error } = useExpenseEventsViaLogs(contractAddress)

const transfersInRange = (
  start: number,
  end: number
): { amount: bigint; tokenAddress: string }[] => {
  const events = expenseEvents.value?.events
  if (!events) return []
  const inRange = (ts: number) => ts >= start && ts <= end
  return [
    ...events.expenseTransfers.items
      .filter((t) => inRange(t.timestamp))
      .map((t) => ({ amount: BigInt(t.amount), tokenAddress: zeroAddress })),
    ...events.expenseTokenTransfers.items
      .filter((t) => inRange(t.timestamp))
      .map((t) => ({ amount: BigInt(t.amount), tokenAddress: t.token }))
  ]
}

/** Sums `transfer` transactions, converted to the local currency. */
const sumInLocalCurrency = (
  transactions: { amount: bigint; tokenAddress: string }[]
): number | null => {
  const spentByToken: Record<string, number> = {}
  for (const token of SUPPORTED_TOKENS) {
    spentByToken[token.id] = 0
  }
  transactions.forEach((transaction) => {
    const token = SUPPORTED_TOKENS.find(
      (t) => t.address.toLowerCase() === transaction.tokenAddress.toLowerCase()
    )
    if (token && spentByToken[token.id] !== undefined) {
      spentByToken[token.id] += parseFloat(formatUnits(transaction.amount, token.decimals))
    }
  })

  return sumFiatValues(
    SUPPORTED_TOKENS.map((token) =>
      valueTokenAmount(
        spentByToken[token.id] ?? 0,
        currencyStore.getTokenInfo(token.id)?.prices.find((price) => price.id === 'local')?.price
      )
    )
  )
}

const monthlySpentLocal = computed(() =>
  sumInLocalCurrency(transfersInRange(startOfMonth, endOfMonth))
)
const prevMonthlySpentLocal = computed(() =>
  sumInLocalCurrency(transfersInRange(startOfPrevMonth, endOfPrevMonth))
)

const totalMonthlySpentAmount = computed(() =>
  formatCurrencyShort(monthlySpentLocal.value, currencyStore.localCurrency.code)
)

const spendingChange = computed(() =>
  percentChange(monthlySpentLocal.value, prevMonthlySpentLocal.value)
)

watch(error, (err) => {
  if (err) {
    toast.add({ title: 'Failed to fetch monthly spent amount', color: 'error' })
    log.error('Failed to fetch monthly spent amount', err)
  }
})
</script>
