<template>
  <UTooltip :text="mintTooltip">
    <ActionButton
      icon="heroicons:plus-circle"
      icon-bg="bg-teal-50 dark:bg-teal-950"
      icon-color="text-teal-700 dark:text-teal-400"
      title="Mint"
      tone-class="border-teal-200 bg-teal-50/60 hover:border-teal-300 hover:bg-teal-100/70 disabled:border-teal-200 disabled:bg-teal-50/50 dark:border-teal-900 dark:bg-teal-950/30 dark:hover:border-teal-800 dark:hover:bg-teal-900/40 dark:disabled:border-teal-900 dark:disabled:bg-teal-950/30"
      :disabled="isWriteDisabled || !canMint"
      data-test="mint-button"
      @click="openModal"
    />

    <UModal
      v-if="modalState.mount"
      v-model:open="modalState.show"
      :title="`Issue ${tokenSymbol} tokens`"
      description="Allocate new tokens to a shareholder. Their ownership stake is calculated based on the total supply at the time of issuance."
      :close="{ onClick: closeModal }"
    >
      <template #body>
        <MintForm v-model="modalState.show" @close-modal="closeModal" />
      </template>
    </UModal>
  </UTooltip>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import ActionButton from '@/components/sections/SherTokenView/ActionButton.vue'
import type { Address } from 'viem'
import { MINTER_ROLE } from '@/queries/investorPermissions.queries'
import MintForm from '@/components/sections/SherTokenView/forms/MintForm.vue'
import { useInvestorHasRole } from '@/composables/investor/permissions'
import { useTeamWriteGuard } from '@/composables/useTeamWriteGuard'
import { useUserSession } from '@/composables/useUserSession'

interface Props {
  tokenSymbol: string
}

defineProps<Props>()

const userSession = useUserSession()
const { isWriteDisabled, archivedTooltip } = useTeamWriteGuard()
const currentAddress = computed(() => userSession.address as Address | undefined)
const minterRole = useInvestorHasRole(MINTER_ROLE, currentAddress)

const modalState = ref({
  mount: false,
  show: false
})

const canMint = computed(() => {
  return minterRole.data.value === true
})

const cannotMintReason = computed(() => {
  if (minterRole.isLoading.value) return 'Checking Investor minter permission'
  if (!canMint.value) return 'Only an account with the Investor minter role can mint tokens'
  return ''
})

const mintTooltip = computed(() => {
  if (archivedTooltip.value) return archivedTooltip.value
  if (!canMint.value) return cannotMintReason.value
  return undefined
})

const openModal = () => {
  if (isWriteDisabled.value || !canMint.value) return
  modalState.value = { mount: true, show: true }
}

const closeModal = () => {
  modalState.value = { mount: false, show: false }
}
</script>
