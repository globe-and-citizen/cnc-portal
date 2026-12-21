<template>
  <UCard data-test="claims-table">
    <template #header>
      <div class="flex items-center justify-between">
        <span>Spending Approvals</span>
        <UTooltip :text="approveMemberTooltip">
          <UButton
            color="success"
            :disabled="
              isWriteDisabled || !(userSession.address === contractOwnerAddress || isBodAction())
            "
            data-test="approve-users-button"
            @click="
              () => {
                approveUsersModal = { mount: true, show: true }
              }
            "
          >
            Approve Member
          </UButton>
        </UTooltip>
      </div>
    </template>

    <ExpenseAccountTable />

    <UModal
      v-if="approveUsersModal.mount"
      v-model:open="approveUsersModal.show"
      :close="{
        onClick: () => {
          approveUsersModal = { mount: false, show: false }
        }
      }"
      title="Grant Spending Approval"
      description="Set spending limits and authorize a member to submit expenses."
    >
      <template #body>
        <ApproveUsersEIP712Form
          v-if="approveUsersModal.mount"
          :form-data="teamMembers"
          :users="foundUsers"
          :loading-approve="loadingApprove"
          :is-bod-action="isBodAction()"
          @approve-user="
            (data: BudgetLimit, memo: string) => {
              approveData = data
              approveMemo = memo
              confirmationModal = true
            }
          "
          @close-modal="approveUsersModal = { mount: false, show: false }"
        />

        <UModal
          v-model:open="confirmationModal"
          title="Review & Sign"
          description="Confirm spending approval details and sign the transaction."
        >
          <template #body>
            <UAlert
              v-if="approveErrorMessage"
              color="error"
              variant="soft"
              :description="approveErrorMessage"
              class="mb-4"
            />
            <ApproveExpenseSummaryForm
              v-if="confirmationModal"
              :budget-limit="approveData!"
              :memo="approveMemo"
              :loading="loadingApprove"
              @submit="approveUser"
              @close="confirmationModal = false"
            />
          </template>
        </UModal>
      </template>
    </UModal>
  </UCard>
</template>
<script setup lang="ts">
import { type Address, zeroAddress } from 'viem'
import type { BudgetLimit, User } from '@/types'
import { budgetLimitTypes, buildContractBudgetLimit } from '@/utils/expenses/model'
import { computed, ref, watch } from 'vue'
import { useChainId, useReadContract, useSignTypedData } from '@wagmi/vue'
import ApproveExpenseSummaryForm from '@/components/sections/ExpenseAccountView/forms/ApproveExpenseSummaryForm.vue'
import ApproveUsersEIP712Form from '@/components/sections/ExpenseAccountView/forms/ApproveUsersEIP712Form.vue'
import ExpenseAccountTable from '@/components/sections/ExpenseAccountView/ExpenseAccountTable.vue'
import { expenseAccountEip712Abi } from '@/artifacts/abi/generated'
import { getAxiosErrorMessage } from '@/utils/errors/http'
import { isExpenseApprovalTokenAllowed } from '@/utils/expenses/tokenPolicy'
import { log } from '@/lib/logging'
import { useCreateExpenseMutation } from '@/queries/expense.queries'
import { useExpenseAccountSupportedTokens } from '@/composables/expenseAccount/reads'
import { useRoute } from 'vue-router'
import { useTeamStore } from '@/stores'
import { useTeamWriteGuard } from '@/composables/useTeamWriteGuard'
import { useUserSession } from '@/composables/useUserSession'

const confirmationModal = ref(false)
const approveErrorMessage = ref('')
const approveUsersModal = ref({ mount: false, show: false })
const foundUsers = ref<User[]>([])
const teamMembers = ref([{ name: '', address: '', isValid: false }])
const loadingApprove = ref(false)
const approveData = ref<BudgetLimit>()
const approveMemo = ref('')

const teamStore = useTeamStore()
const { isWriteDisabled, archivedTooltip } = useTeamWriteGuard()
const userSession = useUserSession()
const toast = useToast()
const route = useRoute()
const chainId = useChainId()
const { signTypedDataAsync, error: signTypedDataError } = useSignTypedData()
const { mutateAsync: addExpenseData, error: errorAddExpenseData } = useCreateExpenseMutation()
const { refetch: refetchSupportedTokens } = useExpenseAccountSupportedTokens()

const expenseAccountEip712Address = computed(
  () => teamStore.getContractAddressByType('ExpenseAccountEIP712') as Address
)

const {
  data: contractOwnerAddress,
  refetch: refetchExpenseAccountGetOwner,
  error: errorGetOwner
} = useReadContract({
  functionName: 'owner',
  address: expenseAccountEip712Address,
  abi: expenseAccountEip712Abi,
  query: {
    staleTime: Infinity
  }
})

const approveMemberTooltip = computed(() => {
  if (archivedTooltip.value) return archivedTooltip.value
  if (!(userSession.address === contractOwnerAddress.value || isBodAction())) {
    return 'Only the contract owner can grant approvals'
  }
  return undefined
})

//#region Functions
const approveUser = async (data: BudgetLimit) => {
  if (data.tokenAddress !== zeroAddress) {
    const support = await refetchSupportedTokens()
    const supported = Array.isArray(support.data)
      ? support.data.filter((address): address is string => typeof address === 'string')
      : undefined
    if (support.isError || !isExpenseApprovalTokenAllowed(data.tokenAddress, supported)) {
      approveErrorMessage.value = 'This token is no longer supported by the Expense Account'
      return
    }
  }

  let message: ReturnType<typeof buildContractBudgetLimit>
  try {
    message = buildContractBudgetLimit(data)
  } catch {
    approveErrorMessage.value =
      'The selected token or amount is not available for Expense Account approval'
    return
  }

  loadingApprove.value = true
  const verifyingContract = expenseAccountEip712Address.value

  const domain = {
    name: 'CNCExpenseAccount',
    version: '1',
    chainId: chainId.value,
    verifyingContract: verifyingContract
  }
  const signedApproval = await signTypedDataAsync({
    types: budgetLimitTypes,
    primaryType: 'BudgetLimit',
    message,
    domain
  })

  const expenseAccountData = {
    body: {
      data,
      signature: signedApproval,
      signedAgainstContractAddress: verifyingContract,
      chainId: chainId.value,
      teamId: route.params.id,
      ...(approveMemo.value ? { memo: approveMemo.value } : {})
    }
  }
  await addExpenseData(expenseAccountData)
  await refetchExpenseAccountGetOwner()
  loadingApprove.value = false
  approveUsersModal.value = { mount: false, show: false }
  approveErrorMessage.value = ''
  confirmationModal.value = false
  toast.add({ title: 'User approved successfully', color: 'success' })
}

const errorMessage = (error: object, message: string) =>
  'reason' in error ? (error.reason as string) : message

const isBodAction = () => false
//#region

//#region Watchers
watch(errorAddExpenseData, (newVal) => {
  if (newVal) {
    approveErrorMessage.value = getAxiosErrorMessage(newVal, 'Error Adding Expense Data')
    log.error('errorAddExpenseData.value', newVal)
    loadingApprove.value = false
  }
})
watch(errorGetOwner, (newVal) => {
  if (newVal)
    toast.add({ title: errorMessage(newVal, 'Error Getting Contract Owner'), color: 'error' })
})
watch(signTypedDataError, (newVal) => {
  if (newVal) {
    approveErrorMessage.value = 'Error signing expense data'
    log.error('signTypedDataError.value', newVal)
    loadingApprove.value = false
  }
})
//#endregion
</script>
