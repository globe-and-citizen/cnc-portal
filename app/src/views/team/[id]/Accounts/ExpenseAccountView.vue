<template>
  <div class="flex flex-col gap-y-8">
    <!-- TODO move it to the top of the page when cash remuneration will have his own page -->
    <!-- Cash Remuneration stats: Only apear for owner -->
    <ExpenseStatsSection />
    <TokenHoldingsSection
      v-if="expenseContractAddress"
      :rows="holdingRows"
      :is-loading="isLoadingHoldings"
    />

    <MyApprovedExpenseSection />

    <ApprovedExpensesSection />
    <ContractOwnerCard v-if="expenseContractAddress" :contract-address="expenseContractAddress" />
    <ExpenseTransactions v-if="expenseContractAddress" :expense-address="expenseContractAddress" />
  </div>
</template>

<script setup lang="ts">
//#region Imports
import ApprovedExpensesSection from '@/components/sections/ExpenseAccountView/ApprovedExpensesSection.vue'
import ContractOwnerCard from '@/components/ui/ContractOwnerCard.vue'
import ExpenseStatsSection from '@/components/sections/ExpenseAccountView/ExpenseStatsSection.vue'
import ExpenseTransactions from '@/components/sections/ExpenseAccountView/ExpenseTransactions.vue'
import MyApprovedExpenseSection from '@/components/sections/ExpenseAccountView/MyApprovedExpenseSection.vue'
import TokenHoldingsSection from '@/components/ui/TokenHoldingsSection.vue'
import { computed } from 'vue'
import { tokenHoldingRows } from '@/utils/tokens/holdings'
import { useContractBalance } from '@/composables/useContractBalance'
import { useTeamStore } from '@/stores'
//#endregion
const teamStore = useTeamStore()

const expenseContractAddress = computed(() =>
  teamStore.getContractAddressByType('ExpenseAccountEIP712')
)
const { data: holdings, isLoading: isLoadingHoldings } = useContractBalance(expenseContractAddress)
const holdingRows = computed(() => tokenHoldingRows(holdings.value))
</script>
