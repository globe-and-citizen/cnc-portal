<template>
  <div v-if="hasTheRight" class="flex justify-end gap-2">
    <TeamArchivedTooltip v-slot="{ disabled: archivedDisabled }">
      <UButton
        color="warning"
        size="sm"
        :disabled="!hasWithdrawableBalance || isLoadingAction || archivedDisabled"
        data-test="owner-withdraw-button"
        label="Return funds to Bank"
        @click="openWithdrawModal"
      />
    </TeamArchivedTooltip>

    <UModal
      v-if="withdrawModal.mount"
      v-model:open="withdrawModal.show"
      title="Confirm Return Transfer"
      description="Review this action before signing the transaction in MetaMask."
      :close="{ onClick: resetWithdrawState }"
    >
      <template #body>
        <div class="space-y-4">
          <UAlert
            v-if="modalWarningMessage"
            color="error"
            variant="soft"
            :description="modalWarningMessage"
            data-test="owner-withdraw-modal-warning"
          />

          <UAlert
            color="warning"
            variant="soft"
            icon="i-heroicons-exclamation-triangle"
            title="Return supported funds to Bank"
            :description="outstandingObligationWarning"
            data-test="outstanding-obligation-warning"
          />

          <div class="flex justify-end gap-2">
            <UButton
              color="neutral"
              variant="outline"
              :disabled="isLoadingAction"
              @click="resetWithdrawState"
            >
              Cancel
            </UButton>

            <UButton
              color="warning"
              :loading="isLoadingAction"
              :disabled="!hasWithdrawableBalance || isLoadingAction"
              data-test="owner-withdraw-modal-confirm-button"
              label="Return Transfer"
              @click="confirmWithdrawFromModal"
            />
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { type Address, encodeFunctionData } from 'viem'
import { cashRemunerationEip712Abi, expenseAccountEip712Abi } from '@/artifacts/abi/generated'
import { computed, ref, watch } from 'vue'
import { contractBalanceKeys, useContractBalance } from '@/composables'
import type { ContractKey } from '@/utils/errors/contractCatalog.types'
import type { ContractType } from '@/types'
import TeamArchivedTooltip from '@/components/ui/TeamArchivedTooltip.vue'
import { classifyError } from '@/utils/errors/classifyContractError'
import { useBodAddAction } from '@/composables/bod/writes'
import { useBodIsBodAction } from '@/composables/bod/reads'
import { useOwnerWithdrawAllToBank as useCashOwnerWithdrawAll } from '@/composables/cashRemuneration/writes'
import { useCashRemunerationOwner } from '@/composables/cashRemuneration/reads'
import { useChainId } from '@wagmi/vue'
import { useExpenseAccountOwner } from '@/composables/expenseAccount/reads'
import { useOwnerWithdrawAllToBank as useExpenseOwnerWithdrawAll } from '@/composables/expenseAccount/writes'
import { useQueryClient } from '@tanstack/vue-query'
import { useTeamStore } from '@/stores'
import { useUserSession } from '@/composables/useUserSession'

type WithdrawContractType = Extract<ContractType, 'CashRemunerationEIP712' | 'ExpenseAccountEIP712'>

const props = defineProps<{
  contractType: WithdrawContractType
}>()

const teamStore = useTeamStore()
const userSession = useUserSession()
const toast = useToast()
const queryClient = useQueryClient()
const chainId = useChainId()

const isSubmitting = ref(false)
const withdrawModal = ref({ mount: false, show: false })
const modalWarningMessage = ref('')

const isCash = computed(() => props.contractType === 'CashRemunerationEIP712')

const outstandingObligationWarning = computed(() =>
  isCash.value
    ? 'This return does not cancel signed payroll claims. Claims may lack funds until Payroll is funded again. Native currency and currently supported tokens are returned; other token balances may remain.'
    : 'This return does not cancel spending approvals. Approved expenses may lack funds until the Expense Account is funded again. Native currency and currently supported tokens are returned; other token balances may remain.'
)

const contractAddress = computed(() => teamStore.getContractAddressByType(props.contractType))

const abi = computed(() => (isCash.value ? cashRemunerationEip712Abi : expenseAccountEip712Abi))

const errorContract = computed<ContractKey>(() =>
  isCash.value ? 'CashRemuneration' : 'ExpenseAccount'
)

const { data: cashRemunerationOwnerAddress } = useCashRemunerationOwner()
const { data: expenseAccountOwnerAddress } = useExpenseAccountOwner()

const ownerAddress = computed(() =>
  isCash.value ? cashRemunerationOwnerAddress.value : expenseAccountOwnerAddress.value
)

const { isBodAction } = useBodIsBodAction(contractAddress as unknown as Address)
const bodAddAction = useBodAddAction()

const isOwner = computed(() => {
  if (typeof ownerAddress.value !== 'string' || !userSession.address) return false
  return ownerAddress.value.toLowerCase() === userSession.address.toLowerCase()
})

const hasTheRight = computed(() => isOwner.value || isBodAction.value)

const { data: balance } = useContractBalance(contractAddress)
const hasWithdrawableBalance = computed(() =>
  (balance.value?.balances ?? []).some((b) => b.raw > 0n)
)

const cashWithdraw = useCashOwnerWithdrawAll()
const expenseWithdraw = useExpenseOwnerWithdrawAll()

const withdrawTx = computed(() => (isCash.value ? cashWithdraw : expenseWithdraw))

const isLoadingAction = computed(
  () => isSubmitting.value || withdrawTx.value.isPending.value || bodAddAction.isPending.value
)

const resetWithdrawState = () => {
  withdrawModal.value = { mount: false, show: false }
  modalWarningMessage.value = ''
}

const refreshContractBalances = async () => {
  if (!contractAddress.value) return

  // Native and ERC-20 amounts share one query per contract now, so a single key
  // covers what used to take a `balance` plus a `readContract` invalidation.
  await queryClient.invalidateQueries({
    queryKey: contractBalanceKeys.detail(contractAddress.value, chainId.value)
  })
}

const openWithdrawModal = () => {
  modalWarningMessage.value = ''
  withdrawModal.value = { mount: true, show: true }
}

const confirmWithdrawFromModal = async () => {
  if (!contractAddress.value) return
  isSubmitting.value = true
  modalWarningMessage.value = ''

  try {
    if (isBodAction.value) {
      bodAddAction.mutate(
        {
          targetAddress: contractAddress.value,
          description: JSON.stringify({
            text: 'Withdraw all funds to Bank',
            title: 'Owner Treasury Withdraw All to Bank'
          }),
          data: encodeFunctionData({
            abi: abi.value,
            functionName: 'ownerWithdrawAllToBank',
            args: []
          }),
          userAddress: userSession.address
        },
        {
          onError: (error) => {
            modalWarningMessage.value = classifyError(error).userMessage
          }
        }
      )
      return
    }

    await withdrawTx.value.mutateAsync({ args: [] })
    toast.add({ title: ' Return Transfer successful', color: 'success' })
    resetWithdrawState()
    await refreshContractBalances()
  } catch (error: unknown) {
    const classified = classifyError(error, { contract: errorContract.value })

    if (classified.category === 'user_rejected') {
      modalWarningMessage.value = 'Owner rejected the request.'
      return
    }

    toast.add({ title: classified.userMessage, color: 'error' })
  } finally {
    isSubmitting.value = false
  }
}

watch(
  () => bodAddAction.isSuccess.value,
  (added) => {
    if (!added) return
    toast.add({
      title: 'Action added successfully, waiting for board confirmation',
      color: 'success'
    })
    resetWithdrawState()
  }
)
</script>
