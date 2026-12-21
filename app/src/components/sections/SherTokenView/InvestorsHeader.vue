<template>
  <div class="flex gap-10">
    <OverviewCard
      :title="`${shareholdersCount} Investors`"
      subtitle="Investors"
      variant="info"
      :card-icon="personIcon"
      :loading="!teamStore.currentTeam"
    >
    </OverviewCard>
    <OverviewCard
      :title="
        tokenBalanceValue != null && tokenSymbolText
          ? formatUnits(tokenBalanceValue, 6) + ' ' + tokenSymbolText
          : EMPTY_VALUE
      "
      subtitle="Your Balance"
      variant="success"
      :card-icon="bagIcon"
      :loading="!teamStore.currentTeam"
    >
    </OverviewCard>
    <OverviewCard
      :title="
        totalSupplyValue != null && tokenSymbolText
          ? formatUnits(totalSupplyValue, 6) + ' ' + tokenSymbolText
          : EMPTY_VALUE
      "
      subtitle="Total Supply"
      variant="warning"
      :card-icon="cartIcon"
      :loading="!teamStore.currentTeam"
    >
    </OverviewCard>
  </div>
</template>

<script setup lang="ts">
import { computed, watch } from 'vue'
import {
  useInvestorBalanceOf,
  useInvestorShareholders,
  useInvestorSymbol,
  useInvestorTotalSupply
} from '@/composables/investor/reads'
import { EMPTY_VALUE } from '@/utils/format'
import OverviewCard from '@/components/ui/OverviewCard.vue'
import bagIcon from '@/assets/bag.svg'
import cartIcon from '@/assets/cart.svg'
import { formatUnits } from 'viem'
import { log } from '@/lib/logging'
import personIcon from '@/assets/person.svg'
import { useTeamStore } from '@/stores'
import { useToast } from '@nuxt/ui/composables'
import { useUserSession } from '@/composables/useUserSession'

const teamStore = useTeamStore()
const toast = useToast()
const userSession = useUserSession()

const { data: tokenSymbol, error: tokenSymbolError } = useInvestorSymbol()
const { data: totalSupply, error: totalSupplyError } = useInvestorTotalSupply()
const { data: tokenBalance, error: tokenBalanceError } = useInvestorBalanceOf(userSession.address)
const { data: shareholders, error: shareholderError } = useInvestorShareholders()

const tokenSymbolText = computed(() =>
  typeof tokenSymbol.value === 'string' ? tokenSymbol.value.trim() : ''
)

const tokenBalanceValue = computed(() =>
  typeof tokenBalance.value === 'bigint' ? tokenBalance.value : undefined
)

const totalSupplyValue = computed(() =>
  typeof totalSupply.value === 'bigint' ? totalSupply.value : undefined
)

const shareholdersCount = computed(() =>
  Array.isArray(shareholders.value) ? shareholders.value.length : 0
)

watch(tokenSymbolError, (value) => {
  if (value) {
    log.error('Error fetching token symbol', value)
    toast.add({ title: 'Error fetching token symbol', color: 'error' })
  }
})

watch(totalSupplyError, (value) => {
  if (value) {
    log.error('Error fetching total supply', value)
    toast.add({ title: 'Error fetching total supply', color: 'error' })
  }
})

watch(tokenBalanceError, () => {
  if (tokenBalanceError.value) {
    log.error('Failed to fetch token balance')
    toast.add({ title: 'Failed to fetch token balance', color: 'error' })
  }
})

watch(shareholderError, (value) => {
  if (value) {
    log.error('Error fetching shareholders', value)
    toast.add({ title: 'Error fetching shareholders', color: 'error' })
  }
})
</script>
