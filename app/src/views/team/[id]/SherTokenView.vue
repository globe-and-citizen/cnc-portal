<template>
  <div class="flex flex-col gap-y-8">
    <InvestorsHeader />
    <ShareholderMigrationBanner />
    <ShareholderClaimSection />
    <InvestorsActions />
    <InvestorPermissionsSection v-if="currentInvestorAddress" />
    <ShareholderList />
  </div>
  <div class="flex flex-col gap-y-8">
    <ContractOwnerCard v-if="investorsAddress" :contract-address="investorsAddress" />
    <InvestorsTransactions />
  </div>
</template>

<script setup lang="ts">
import ContractOwnerCard from '@/components/ui/ContractOwnerCard.vue'
import InvestorPermissionsSection from '@/components/sections/SherTokenView/InvestorPermissionsSection.vue'
import InvestorsActions from '@/components/sections/SherTokenView/InvestorsActions.vue'
import InvestorsHeader from '@/components/sections/SherTokenView/InvestorsHeader.vue'
import InvestorsTransactions from '@/components/sections/SherTokenView/InvestorsTransactions.vue'
import ShareholderClaimSection from '@/components/sections/SherTokenView/ShareholderClaimSection.vue'
import ShareholderList from '@/components/sections/SherTokenView/ShareholderList.vue'
import ShareholderMigrationBanner from '@/components/sections/SherTokenView/ShareholderMigrationBanner.vue'
import { computed } from 'vue'
import { useTeamStore } from '@/stores/teamStore'

const teamStore = useTeamStore()

const investorsAddress = computed(() => teamStore.getInvestorAddress())
const currentInvestorAddress = computed(() => teamStore.getContractAddressByType('Investor'))
</script>
