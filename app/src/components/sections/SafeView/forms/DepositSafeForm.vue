<template>
  <UStepper
    v-if="selectedToken?.token.id !== 'native'"
    v-model="currentStep"
    :items="stepperItems"
    disabled
    class="my-4 w-full"
  />

  <UForm :schema="formSchema" :state="{ amount }" @submit="submitForm">
    <UFormField name="amount" class="w-full">
      <TokenAmountInput
        v-model="tokenAmountModel"
        :tokens="tokenList"
        :is-loading="isLoading"
        @validation="isAmountValid = $event"
      >
        <template #label>
          <div class="flex w-full items-center justify-between text-sm font-medium">
            <span>Deposit</span>
            <span class="text-xs text-gray-500 dark:text-gray-400">
              Balance: {{ selectedToken?.amount }} {{ selectedToken?.token.symbol }}
            </span>
          </div>
        </template>
      </TokenAmountInput>
    </UFormField>

    <UAlert
      v-if="errorMessage"
      color="error"
      variant="soft"
      :description="errorMessage"
      icon="i-lucide-circle-alert"
      class="mt-3"
    />

    <div class="mt-4 flex justify-between">
      <UButton
        color="neutral"
        variant="outline"
        type="button"
        data-test="cancel-button"
        @click="handleCancel"
      >
        Cancel
      </UButton>
      <TeamArchivedTooltip v-slot="{ disabled: archivedDisabled }">
        <UButton
          color="primary"
          type="submit"
          :loading="submitting"
          :disabled="isLoading || submitting || nativeDeposit.isPending.value || archivedDisabled"
          data-test="deposit-button"
        >
          {{ submitLabel }}
        </UButton>
      </TeamArchivedTooltip>
    </div>
  </UForm>
</template>

<script setup lang="ts">
import { type Address, parseEther, zeroAddress } from 'viem'
import { SUPPORTED_TOKENS, type TokenId } from '@/constant'
import { computed, ref } from 'vue'
import { contractBalanceKeys, useContractBalance } from '@/composables/useContractBalance'
import { useERC20Approve, useERC20Transfer } from '@/composables/erc20/writes'
import TeamArchivedTooltip from '@/components/ui/TeamArchivedTooltip.vue'
import TokenAmountInput from '@/components/ui/inputs/TokenAmountInput.vue'
import { useChainId } from '@wagmi/vue'
import { useCurrencyStore } from '@/stores'
import { useErc20Allowance } from '@/composables/erc20/reads'
import { useQueryClient } from '@tanstack/vue-query'
import { useSafeSendTransaction } from '@/composables/transactions/useSafeSendTransaction'
import { useUserSession } from '@/composables/useUserSession'
import { z } from 'zod'

const queryClient = useQueryClient()
const chainId = useChainId()

const emits = defineEmits(['closeModal'])
const props = defineProps<{
  safeAddress: Address
}>()

function reset() {
  amount.value = ''
  selectedTokenId.value = 'native'
  currentStep.value = 0
  submitting.value = false
  isAmountValid.value = false
}

// Component state
const amount = ref<string>('')
const selectedTokenId = ref<TokenId>('native')
const tokenAmountModel = computed({
  get: () => ({ amount: amount.value, tokenId: selectedTokenId.value }),
  set: (value: { amount: string; tokenId: TokenId }) => {
    amount.value = value.amount ?? ''
    selectedTokenId.value = value.tokenId ?? 'native'
  }
})
const currentStep = ref(0)
const stepperItems = [
  { title: 'Amount', value: 0 },
  { title: 'Approval', value: 1 },
  { title: 'Deposit', value: 2 }
]
const submitting = ref(false)
const isAmountValid = ref(false)

const formSchema = computed(() =>
  z.object({
    amount: z
      .string()
      .trim()
      .min(1, 'Amount is required.')
      .refine((value) => {
        if (!/^(?:\d+\.?\d*|\.\d+)$/.test(value)) return false
        const numericAmount = Number(value)
        return Number.isFinite(numericAmount) && numericAmount > 0
      }, 'Enter a valid amount greater than 0.')
      .refine((value) => {
        if (!selectedToken.value) return true
        return Number(value) <= (selectedToken.value.amount ?? 0)
      }, 'Amount exceeds available balance.')
  })
)

// Stores
const currencyStore = useCurrencyStore()
const userSession = useUserSession()
const toast = useToast()

const errorMessage = computed(() => {
  const err =
    nativeDeposit.error.value || ERC20ApproveResult.error.value || erc20Transfer.error.value
  return err ? ((err as { shortMessage?: string }).shortMessage ?? err.message) : null
})

// Reactive state for balances
const { data: balance, isLoading } = useContractBalance(userSession.address)
const balances = computed(() => balance.value?.balances ?? [])

// Native token deposit using safe transaction handler
const nativeDeposit = useSafeSendTransaction({
  to: computed(() => props.safeAddress)
})

// Computed properties
const tokenList = computed(() =>
  SUPPORTED_TOKENS.map((token) => ({
    symbol: token.symbol,
    tokenId: token.id,
    name: token.name,
    code: token.code,
    balance: balances.value.find((b) => b.token.id === token.id)?.amount ?? 0,
    price: currencyStore.getTokenPrice(token.id)
  }))
)

// computed property for selected token
const selectedToken = computed(() =>
  balances.value.find((b) => b.token.id === selectedTokenId.value)
)
const submitLabel = computed(() =>
  selectedToken.value?.token.id !== 'native' && currentStep.value === 1 ? 'Approval' : 'Deposit'
)
const selectedTokenAddress = computed<Address>(
  () => selectedToken.value?.token.address ?? zeroAddress
)

const { data: allowance } = useErc20Allowance(
  selectedTokenAddress,
  userSession.address,
  props.safeAddress
)

const allowanceValue = computed<bigint>(() =>
  typeof allowance.value === 'bigint' ? allowance.value : 0n
)

// Computed values for approval composable
const bigIntAmount = computed(() => {
  // Handle NaN case
  return isNaN(Number(amount.value)) ? 0n : BigInt(Number(amount.value) * 1e6)
})

const ERC20ApproveResult = useERC20Approve(selectedTokenAddress)
const erc20Transfer = useERC20Transfer(selectedTokenAddress)

const handleCancel = () => {
  reset()
  emits('closeModal')
}

const submitForm = async () => {
  if (!isAmountValid.value) return
  if (nativeDeposit.isPending.value) return
  submitting.value = true
  try {
    // Deposit of native token (ETH/POL...)
    if (selectedTokenId.value === 'native') {
      await nativeDeposit.mutateAsync({ value: parseEther(amount.value) })
      submitting.value = false
      amount.value = ''
      toast.add({
        title: `${selectedToken.value?.token.code} deposited successfully`,
        color: 'success'
      })
      emits('closeModal')
      return
    } else {
      // USDC deposit workflow - step 1 to 2 to 3 in one execution
      if (!(allowanceValue.value >= bigIntAmount.value)) {
        currentStep.value = 1

        // Run spending cap approval and wait for confirmation
        await ERC20ApproveResult.mutateAsync({
          args: [props.safeAddress, bigIntAmount.value]
        })
      }

      // Step 3: Proceed to transfer (continue from step 2 if approval was done)
      currentStep.value = 2

      await erc20Transfer.mutateAsync({
        args: [props.safeAddress, bigIntAmount.value]
      })

      // V3 invalidates `readContract` queries on the token address; the Safe's
      // own token balances live on their own key, so invalidate it here.
      // `chainId` is a ref — it has to be unwrapped, or the key never matches.
      await queryClient.invalidateQueries({
        queryKey: contractBalanceKeys.detail(props.safeAddress, chainId.value)
      })

      submitting.value = false
      amount.value = ''
      toast.add({
        title: `${selectedToken.value?.token.code} deposited successfully`,
        color: 'success'
      })
      emits('closeModal')
    }
  } catch (error) {
    console.error('Deposit failed:', error)
    submitting.value = false
  }
}
</script>
