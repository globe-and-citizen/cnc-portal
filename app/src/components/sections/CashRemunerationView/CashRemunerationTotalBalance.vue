<template>
  <OverviewCard
    :title="balance?.total.local.formatted ?? 0"
    variant="success"
    subtitle="Total Balance"
    :card-icon="bagIcon"
    :loading="isLoadingBalance"
  >
    <TrendIndicator :change="balanceChange" period="last week" />
  </OverviewCard>
</template>
<script lang="ts" setup>
import { computed, watch } from 'vue'
import OverviewCard from '@/components/ui/OverviewCard.vue'
import TrendIndicator from '@/components/ui/TrendIndicator.vue'
import bagIcon from '@/assets/bag.svg'
import { log } from '@/lib/logging'
import { percentChange } from '@/utils/currency/valuation'
import { useContractBalance } from '@/composables/useContractBalance'
import { usePastContractBalance } from '@/composables/usePastContractBalance'
import { useTeamStore } from '@/stores'

const WEEK_IN_SECONDS = 7 * 24 * 60 * 60

const teamStore = useTeamStore()

const contractAddress = teamStore.getContractAddressByType('CashRemunerationEIP712')
const { isLoading: isLoadingBalance, data: balance } = useContractBalance(contractAddress)
const { data: balanceLastWeek, error: balanceLastWeekError } = usePastContractBalance(
  contractAddress,
  WEEK_IN_SECONDS
)

const balanceChange = computed(() =>
  percentChange(balance.value?.total.local.value, balanceLastWeek.value?.total.local.value)
)

watch(balanceLastWeekError, (err) => {
  if (err) log.error('Failed to read the payroll balance of last week', err)
})
</script>
