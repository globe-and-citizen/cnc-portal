<template>
  <OverviewCard
    :title="totalPendingAmount"
    subtitle="Pending Claim"
    variant="info"
    :card-icon="personIcon"
    :loading="isFetching"
  >
    <div class="flex flex-row gap-1 text-black">
      <img :src="uptrendIcon" alt="status-icon" />
      <div>
        <span class="text-sm font-semibold" data-test="percentage-increase">+ 12.3% </span>
        <span class="text-xs font-medium text-[#637381]">than last week</span>
      </div>
    </div>
  </OverviewCard>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import { useCurrencyStore, useTeamStore } from '@/stores'
import OverviewCard from '@/components/ui/OverviewCard.vue'
import { formatCurrencyShort } from '@/utils/currency/display'
import { log } from '@/lib/logging'
import personIcon from '@/assets/person.svg'
import { sumClaimPayoutsInFiat } from '@/utils/wages/model'
import uptrendIcon from '@/assets/uptrend.svg'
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
    status: 'signed'
  }
})

const totalPendingAmount = computed(() => {
  const rows = weeklyClaims.value?.data
  if (!rows) return ''
  const total = sumClaimPayoutsInFiat(rows, (type) => currencyStore.getTokenPrice(type))
  return formatCurrencyShort(total, currency.value.code)
})

watch(error, (err) => {
  if (err) {
    toast.add({ title: 'Failed to fetch monthly pending amount', color: 'error' })
    log.error('Failed to fetch monthly pending amount', err)
  }
})
</script>
