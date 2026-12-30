<template>
  <OverviewCard
    :title="totalMonthlyClaim"
    subtitle="Month Claimed"
    variant="warning"
    :card-icon="cartIcon"
    :loading="isFetching"
  >
    <TrendIndicator :change="monthlyClaimChange" period="last month" />
  </OverviewCard>
</template>

<script setup lang="ts">
import {
  type TimeRange,
  currentUtcMonth,
  isWithinRange,
  sameElapsedPeriodLastMonth
} from '@/utils/dates/monthToDate'
import { computed, watch } from 'vue'
import { useCurrencyStore, useTeamStore } from '@/stores'
import OverviewCard from '@/components/ui/OverviewCard.vue'
import TrendIndicator from '@/components/ui/TrendIndicator.vue'
import cartIcon from '@/assets/cart.svg'
import { formatCurrencyShort } from '@/utils/currency/display'
import { log } from '@/lib/logging'
import { percentChange } from '@/utils/currency/valuation'
import { sumClaimPayoutsInFiat } from '@/utils/wages/model'
import { useGetTeamWeeklyClaimsQuery } from '@/queries'
import { useStorage } from '@vueuse/core'

const teamStore = useTeamStore()
const toast = useToast()
const currencyStore = useCurrencyStore()

const currency = useStorage('currency', {
  code: 'USD',
  name: 'US Dollar',
  symbol: '$'
})

const {
  data: weeklyClaims,
  isLoading: isFetching,
  error
} = useGetTeamWeeklyClaimsQuery({
  queryParams: {
    teamId: computed(() => teamStore.currentTeamId),
    status: 'withdrawn'
  }
})

function withdrawnAmountWithin(range: TimeRange): number | null {
  const withdrawnClaims = weeklyClaims.value?.data
  if (!withdrawnClaims) return null
  return sumClaimPayoutsInFiat(
    withdrawnClaims.filter(({ updatedAt }) => isWithinRange(new Date(updatedAt), range)),
    (type) => currencyStore.getTokenPrice(type)
  )
}

const monthlyClaim = computed(() => withdrawnAmountWithin(currentUtcMonth(new Date())))

const totalMonthlyClaim = computed(() =>
  weeklyClaims.value ? formatCurrencyShort(monthlyClaim.value, currency.value.code) : ''
)

const monthlyClaimChange = computed(() =>
  percentChange(monthlyClaim.value, withdrawnAmountWithin(sameElapsedPeriodLastMonth(new Date())))
)

watch(error, (err) => {
  if (err) {
    toast.add({ title: 'Failed to fetch monthly withdrawn amount', color: 'error' })
    log.error('Failed to fetch monthly withdrawn amount', err)
  }
})
</script>
