<template>
  <UCard class="w-full justify-between">
    <template #header>Shareholders List</template>
    <UTable
      :data="
        shareholdersList.map((shareholder, index) => ({
          index: index + 1,
          name: getShareholderName(shareholder.shareholder) || 'Unknown',
          address: shareholder.shareholder,
          balance: `${formatUnits(shareholder.amount, 6)} ${tokenSymbolText}`,
          percentage:
            !totalSupplyLoading && totalSupplyValue != null
              ? `${formatStakePercentageFromSupply(shareholder.amount, totalSupplyValue, 2, true)}%`
              : '...%',
          shareholder: shareholder.shareholder,
          amount: shareholder.amount
        })) ?? []
      "
      :columns="columns"
      :loading="shareholdersLoading"
    >
      <template #address-cell="{ row: { original: row } }">
        <div class="flex w-full">
          <UserIdentity
            :user="
              teamStore.currentTeam?.members?.find((member) => member.address === row.address) || {
                address: row.address,
                name: getShareholderName(row.address) || 'Unknown'
              }
            "
          />
        </div>
      </template>

      <template #actions-cell="{ row: { original: row } }">
        <div class="flex w-full">
          <UTooltip :text="mintIndividualTooltip">
            <UButton
              color="primary"
              :disabled="isWriteDisabled || !canMint"
              data-test="mint-individual"
              @click="openMintIndividualModal(row.shareholder)"
            >
              Mint Individual
            </UButton>
          </UTooltip>
        </div>
      </template>
    </UTable>
    <UModal
      v-model:open="mintIndividualModal.show"
      title="Mint Tokens for Shareholder"
      description="Mint tokens directly for the selected shareholder."
      :close="{
        onClick: () => {
          mintIndividualModal = { mount: false, show: false }
        }
      }"
    >
      <template #body>
        <MintForm
          v-if="mintIndividualModal.mount"
          v-model="mintIndividualModal.show"
          :member-input="{
            name: getShareholderName(selectedShareholder!),
            address: selectedShareholder!
          }"
          :disabled="true"
          @close-modal="() => (mintIndividualModal = { mount: false, show: false })"
        />
      </template>
    </UModal>
  </UCard>
</template>
<script setup lang="ts">
import { type Address, formatUnits } from 'viem'
import { computed, ref, watch } from 'vue'
import {
  useInvestorShareholders,
  useInvestorSymbol,
  useInvestorTotalSupply
} from '@/composables/investor/reads'
import { MINTER_ROLE } from '@/queries/investorPermissions.queries'
import MintForm from '@/components/sections/SherTokenView/forms/MintForm.vue'
import UserIdentity from '@/components/ui/UserIdentity.vue'
import { formatStakePercentageFromSupply } from '@/utils/investors/mintAllocation'
import { log } from '@/lib/logging'
import { useInvestorHasRole } from '@/composables/investor/permissions'
import { useTeamStore } from '@/stores'
import { useTeamWriteGuard } from '@/composables/useTeamWriteGuard'
import { useUserSession } from '@/composables/useUserSession'

type ShareholderInfo = {
  shareholder: Address
  amount: bigint
}

const mintIndividualModal = ref({
  mount: false,
  show: false
})
const selectedShareholder = ref<Address | null>(null)

const teamStore = useTeamStore()
const userSession = useUserSession()
const { isWriteDisabled, archivedTooltip } = useTeamWriteGuard()
const currentAccount = computed(() => userSession.address as Address | undefined)
const minterRole = useInvestorHasRole(MINTER_ROLE, currentAccount)
const canMint = computed(() => minterRole.data.value === true)

const mintIndividualTooltip = computed(() => {
  if (archivedTooltip.value) return archivedTooltip.value
  if (minterRole.isLoading.value) return 'Checking Investor minter permission'
  if (!canMint.value) {
    return 'Only an account with the Investor minter role can mint tokens for shareholders'
  }
  return undefined
})

function openMintIndividualModal(shareholder: Address) {
  if (isWriteDisabled.value || !canMint.value) return
  selectedShareholder.value = shareholder
  mintIndividualModal.value = { mount: true, show: true }
}

const { data: tokenSymbol, error: tokenSymbolError } = useInvestorSymbol()

const {
  data: totalSupply,
  isLoading: totalSupplyLoading,
  error: totalSupplyError
} = useInvestorTotalSupply()

const {
  data: shareholders,
  isLoading: shareholdersLoading,
  error: shareholderError
} = useInvestorShareholders()

const shareholdersList = computed<ShareholderInfo[]>(() => {
  return Array.isArray(shareholders.value) ? (shareholders.value as ShareholderInfo[]) : []
})

const tokenSymbolText = computed(() =>
  typeof tokenSymbol.value === 'string' ? tokenSymbol.value : ''
)

const totalSupplyValue = computed(() =>
  typeof totalSupply.value === 'bigint' ? totalSupply.value : undefined
)

const getShareholderName = (address: Address) => {
  const member = teamStore.currentTeam?.members?.find((member) => member.address === address)
  const contract = teamStore.currentTeam?.teamContracts?.find(
    (contract) => contract.address === address
  )
  return member ? member.name : contract ? contract.type : 'Unknown'
}

watch(tokenSymbolError, (value) => {
  if (value) {
    log.error('Error fetching token symbol', value)
  }
})

watch(totalSupplyError, (value) => {
  if (value) {
    log.error('Error fetching total supply', value)
  }
})

watch(shareholderError, (value) => {
  if (value) {
    log.error('Error fetching shareholders', value)
  }
})

const columns = [
  { accessorKey: 'index', header: 'No' },
  { accessorKey: 'address', header: 'Member' },
  { accessorKey: 'percentage', header: 'Percentage' },
  { accessorKey: 'balance', header: 'Balance' },
  { accessorKey: 'actions', header: 'Actions' }
]
</script>
