<template>
  <div class="flex items-center gap-2 py-0.5 pl-4">
    <UBadge :color="color" variant="soft">{{ getTransactionTypeLabel(type) }}</UBadge>
    <UserIdentity :user="resolveUser(otherAddress)" />
    <span v-if="percentage" class="text-muted text-xs">— {{ percentage }}</span>
    <span v-if="Number(amount) > 0 && token !== '-'" class="text-muted text-xs">
      · {{ formatCryptoAmount(String(amount)) }} {{ token }}
    </span>
    <span v-if="reason" class="text-muted text-xs">({{ reason }})</span>
  </div>
</template>

<script setup lang="ts">
import type { UBadgeColor } from '@/types/ui'
import UserIdentity from '@/components/ui/UserIdentity.vue'
import { computed } from 'vue'
import { formatCryptoAmount } from '@/utils/currency/display'
import { formatPercent } from '@/utils/format'
import { getTransactionTypeLabel } from '@/utils/transactions/registry'
import { useTransactionPresentation } from '@/composables/transactions/useTransactionPresentation'

const props = withDefaults(
  defineProps<{
    type: string
    otherAddress: string
    amount: string | number
    token: string
    color?: UBadgeColor
    reason?: string
    parentAmount?: string | number
  }>(),
  { color: 'primary', reason: undefined, parentAmount: undefined }
)
const { resolveUser } = useTransactionPresentation()

const percentage = computed(() => {
  const parentAmt = Number(props.parentAmount)
  const childAmt = Number(props.amount)
  if (parentAmt > 0 && childAmt > 0) return formatPercent(childAmt / parentAmt)
  return null
})
</script>
