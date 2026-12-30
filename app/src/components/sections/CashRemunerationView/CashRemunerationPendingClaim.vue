<template>
  <OverviewCard
    :title="totalPendingAmount"
    subtitle="Pending Claim"
    variant="info"
    :card-icon="personIcon"
    :loading="isFetching"
  >
    <TrendIndicator :change="pendingAmountChange" period="last week" />
  </OverviewCard>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import { useCurrencyStore, useTeamStore } from '@/stores'
import OverviewCard from '@/components/ui/OverviewCard.vue'
import TrendIndicator from '@/components/ui/TrendIndicator.vue'
import type { WeeklyClaim } from '@/types'
import { claimsPendingAt } from '@/utils/claims/pendingClaims'
import { formatCurrencyShort } from '@/utils/currency/display'
import { log } from '@/lib/logging'
import { percentChange } from '@/utils/currency/valuation'
import personIcon from '@/assets/person.svg'
import { sumClaimPayoutsInFiat } from '@/utils/wages/model'
import { useGetTeamWeeklyClaimsQuery } from '@/queries'
import { useStorage } from '@vueuse/core'

const WEEK_IN_MILLISECONDS = 7 * 24 * 60 * 60 * 1000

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
    status: 'signed'
  }
})

const { data: withdrawnClaims, error: withdrawnError } = useGetTeamWeeklyClaimsQuery({
  queryParams: { teamId: computed(() => teamStore.currentTeamId), status: 'withdrawn' }
})

const { data: disabledClaims, error: disabledError } = useGetTeamWeeklyClaimsQuery({
  queryParams: { teamId: computed(() => teamStore.currentTeamId), status: 'disabled' }
})

const valueOf = (claims: readonly WeeklyClaim[]): number | null =>
  sumClaimPayoutsInFiat(claims, (type) => currencyStore.getTokenPrice(type))

const pendingAmount = computed(() => (weeklyClaims.value ? valueOf(weeklyClaims.value.data) : null))

const totalPendingAmount = computed(() =>
  weeklyClaims.value ? formatCurrencyShort(pendingAmount.value, currency.value.code) : ''
)

const pendingAmountLastWeek = computed(() => {
  if (!weeklyClaims.value || !withdrawnClaims.value || !disabledClaims.value) return null
  const claimsLastWeek = claimsPendingAt(
    [...weeklyClaims.value.data, ...withdrawnClaims.value.data, ...disabledClaims.value.data],
    new Date(Date.now() - WEEK_IN_MILLISECONDS)
  )
  return claimsLastWeek && valueOf(claimsLastWeek)
})

const pendingAmountChange = computed(() =>
  percentChange(pendingAmount.value, pendingAmountLastWeek.value)
)

watch(error, (err) => {
  if (err) {
    toast.add({ title: 'Failed to fetch monthly pending amount', color: 'error' })
    log.error('Failed to fetch monthly pending amount', err)
  }
})

watch([withdrawnError, disabledError], (errors) => {
  const err = errors.find(Boolean)
  if (err) log.error('Failed to compare pending claims with last week', err)
})
</script>
