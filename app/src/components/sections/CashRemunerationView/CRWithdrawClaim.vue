<template>
  <a
    v-if="isDropDown"
    data-test="withdraw-action"
    :class="[
      'block w-full cursor-pointer px-3 py-1.5 text-sm',
      { disabled: withdrawTx.isPending.value || isTeamArchived }
    ]"
    :aria-disabled="withdrawTx.isPending.value || isTeamArchived"
    :tabindex="withdrawTx.isPending.value || isTeamArchived ? -1 : 0"
    :style="{ pointerEvents: withdrawTx.isPending.value || isTeamArchived ? 'none' : undefined }"
    :title="isTeamArchived ? archivedTooltip : undefined"
    @click="
      async () => {
        if (withdrawTx.isPending.value || isTeamArchived) return
        if (!isClaimOwner) {
          emit('claim-withdrawn')
          return
        }
        await withdrawClaim()
        emit('claim-withdrawn')
      }
    "
  >
    <UIcon
      v-if="withdrawTx.isPending.value"
      name="i-lucide-loader-circle"
      class="mr-2 h-3 w-3 animate-spin"
    />
    Withdraw
  </a>
  <UTooltip v-else :text="archivedTooltip">
    <UButton
      :disabled="disabled || isTeamArchived"
      :loading="withdrawTx.isPending.value"
      color="warning"
      data-test="withdraw-button"
      size="sm"
      label="Withdraw"
      @click="async () => await withdrawClaim()"
    />
  </UTooltip>
</template>

<script setup lang="ts">
import { type Address, recoverTypedDataAddress, zeroAddress } from 'viem'
import {
  CASH_REMUNERATION_EIP712_TYPES,
  buildCashRemunerationDomain
} from './cashRemunerationEip712'
import { USDC_ADDRESS } from '@/constant'
import type { WeeklyClaim } from '@/types'
import { buildWageClaimPayload } from '@/utils/wages/model'
import { cashRemunerationEip712Abi } from '@/artifacts/abi/generated'
import { classifyError } from '@/utils/errors/classifyContractError'
import { config } from '@/wagmi.config'
import { log } from '@/lib/logging'
import { readContract } from '@wagmi/core'
import { useChainId } from '@wagmi/vue'
import { useSyncWeeklyClaimsMutation } from '@/queries'
import { useTeamStore } from '@/stores'
import { useTeamWriteGuard } from '@/composables/useTeamWriteGuard'
import { useToast } from '@nuxt/ui/composables'
import { useWithdraw } from '@/composables/cashRemuneration/writes'

const props = defineProps<{
  weeklyClaim: WeeklyClaim
  disabled?: boolean
  isDropDown?: boolean
  isClaimOwner?: boolean
}>()

const emit = defineEmits(['claim-withdrawn'])

const teamStore = useTeamStore()
const toast = useToast()
const { isWriteDisabled: isTeamArchived, archivedTooltip } = useTeamWriteGuard()

const withdrawTx = useWithdraw()
const chainId = useChainId()

const { mutateAsync: syncWeeklyClaim, error: syncWeeklyClaimError } = useSyncWeeklyClaimsMutation()

const getTokenAddress = (type: string): Address => {
  if (type === 'native') return zeroAddress
  if (type === 'usdc') return USDC_ADDRESS
  return teamStore.getInvestorAddress() as Address
}

const withdrawClaim = async () => {
  if (withdrawTx.isPending.value || isTeamArchived.value) return
  if (props.weeklyClaim.status !== 'signed' || !props.weeklyClaim.signature) return

  const currentContract = teamStore.getContractAddressByType('CashRemunerationEIP712')

  if (!currentContract) {
    toast.add({ title: 'Cash Remuneration EIP712 contract address not found', color: 'error' })
    return
  }

  // Guard 1 — DB source of truth: if the claim carries the contract/chain it was signed
  // for, block the withdraw when it doesn't match the currently active deployment.
  const signedFor = props.weeklyClaim.data
  if (
    signedFor?.contractAddress &&
    signedFor.contractAddress.toLowerCase() !== currentContract.toLowerCase()
  ) {
    toast.add({
      title: 'Signature issued for a different CashRemuneration contract',
      description: `Signed for ${signedFor.contractAddress}, active contract ${currentContract}.`,
      color: 'error'
    })
    return
  }
  if (signedFor?.chainId && signedFor.chainId !== chainId.value) {
    toast.add({
      title: 'Signature issued on a different network',
      description: `Signed on chain ${signedFor.chainId}, active network ${chainId.value}.`,
      color: 'error'
    })
    return
  }

  const claimData = buildWageClaimPayload({ weeklyClaim: props.weeklyClaim, getTokenAddress })

  // Guard 2 — EIP-712 recovery against the currently active contract. Catches legacy
  // signatures with no `data.contractAddress` and any mismatch missed by Guard 1.
  const signature = props.weeklyClaim.signature as `0x${string}` | null
  if (!signature) {
    toast.add({ title: 'Missing signature', color: 'error' })
    return
  }

  try {
    const [recovered, contractOwner] = await Promise.all([
      recoverTypedDataAddress({
        domain: buildCashRemunerationDomain({
          chainId: chainId.value,
          verifyingContract: currentContract
        }),
        types: CASH_REMUNERATION_EIP712_TYPES,
        primaryType: 'WageClaim',
        message: {
          employeeAddress: claimData.employeeAddress,
          minutesWorked: claimData.minutesWorked,
          wages: claimData.wages,
          date: claimData.date
        },
        signature
      }),
      readContract(config, {
        address: currentContract,
        abi: cashRemunerationEip712Abi,
        functionName: 'owner'
      })
    ])

    if (recovered.toLowerCase() !== contractOwner.toLowerCase()) {
      const sameContractAndChain =
        !!signedFor?.contractAddress &&
        signedFor.contractAddress.toLowerCase() === currentContract.toLowerCase() &&
        signedFor.chainId === chainId.value

      toast.add({
        title: sameContractAndChain
          ? 'Signature no longer valid for this claim'
          : 'Invalid signature for this contract',
        description: sameContractAndChain
          ? `It does not match this claim and the current owner ${contractOwner}. Please request a new signature from the current owner.`
          : 'This signature was issued for a different contract or network. Please request a new signature.',
        color: 'error'
      })
      return
    }
  } catch (error) {
    log.error('Signature verification failed', error)
    toast.add({ title: 'Signature verification failed', color: 'error' })
    return
  }

  const handleWithdrawSuccess = async () => {
    toast.add({ title: 'Claim withdrawn', color: 'success' })

    if (teamStore.currentTeamId) {
      await syncWeeklyClaim({ queryParams: { teamId: teamStore.currentTeamId } })

      if (syncWeeklyClaimError.value) {
        toast.add({ title: 'Failed to update Claim status', color: 'error' })
      }
    }

    emit('claim-withdrawn')
  }

  // withdraw
  withdrawTx.mutate(
    { args: [claimData, signature] },
    {
      onSuccess: () => {
        void handleWithdrawSuccess().catch((error: unknown) => {
          log.error('Failed to update Claim status', error)
        })
      },
      onError: (error) => {
        log.error('Withdraw error', error)

        const classified = classifyError(error, { contract: 'CashRemuneration' })

        // Silent when user cancels from wallet — nothing to show.
        if (classified.category === 'user_rejected') return

        toast.add({
          title: classified.userMessage,
          color: 'error'
        })
      }
    }
  )
}
</script>
