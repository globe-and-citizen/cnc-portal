<template>
  <UForm :schema="schema" :state="formState" class="flex flex-col gap-4" @submit="handleSubmit">
    <!-- BOD Description -->
    <div v-if="isBodAction">
      <p data-test="bod-notification" class="text-sm text-red-500">
        This approval will be submitted as a board of directors action.
      </p>
      <UFormField label="Description" name="description" required class="mt-2">
        <UInput
          v-model="state.description"
          placeholder="Enter a description"
          class="w-full"
          data-test="description-input"
        />
      </UFormField>
    </div>

    <!-- Member + Token -->
    <div>
      <SelectMemberWithTokenInput v-model="state.input" :token-options="tokenOptions" />
      <UFormField name="input.address" data-test="address-error" />
      <UFormField name="input.token" />
      <UAlert
        v-if="supportedTokensError"
        color="warning"
        variant="soft"
        data-test="token-support-error"
        description="ERC-20 token support could not be loaded. Native currency remains available."
      />
    </div>

    <!-- Budget Amount -->
    <UFormField label="Budget Amount" name="amount">
      <div class="flex items-center gap-2">
        <UInput
          type="number"
          class="grow"
          data-test="amount-input"
          :model-value="state.amount"
          placeholder="0.00"
          step="0.01"
          min="0"
          @update:model-value="(v: unknown) => (state.amount = Number(v))"
        />
        <USelect
          v-model="state.frequencyType"
          :items="frequencyTypes"
          value-key="value"
          data-test="frequency-select"
        />
      </div>
    </UFormField>

    <!-- Custom Frequency -->
    <UFormField
      v-if="state.frequencyType === 4"
      label="Custom Frequency"
      name="customFrequencyDays"
      hint="Period in days (converted to seconds for the contract)"
    >
      <UInput
        type="number"
        class="w-full"
        data-test="custom-frequency-input"
        :model-value="state.customFrequencyDays"
        placeholder="7"
        min="1"
        step="1"
        @update:model-value="(v: unknown) => (state.customFrequencyDays = Number(v))"
      />
    </UFormField>

    <!-- Duration -->
    <div class="flex flex-col gap-3">
      <span class="font-semibold">Duration</span>
      <UFormField label="Start Date" name="startDate">
        <UPopover v-model:open="isStartDateOpen">
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-calendar"
            :label="startDate?.toString() || 'Pick start date'"
            class="w-full justify-start"
            data-test="start-date-picker"
          />
          <template #content>
            <UCalendar
              v-model="startDate"
              :min-value="todayDate"
              class="p-2"
              @update:model-value="isStartDateOpen = false"
            />
          </template>
        </UPopover>
      </UFormField>

      <UFormField label="End Date" name="endDate">
        <UPopover>
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-calendar"
            :label="endDate?.toString() || 'Pick end date'"
            class="w-full justify-start"
            data-test="end-date-picker"
          />
          <template #content>
            <UCalendar v-model="endDate" :min-value="startDate ?? todayDate" class="p-2" />
          </template>
        </UPopover>
      </UFormField>
    </div>

    <MemoField
      v-model="state.memo"
      help="Explains this approval to team members. Not shown in Accounting."
    />

    <UAlert
      v-if="errorMessage"
      color="error"
      variant="soft"
      :description="errorMessage"
      icon="i-lucide-circle-alert"
      class="mt-2"
      data-test="error-alert"
    />

    <!-- Actions -->
    <div class="mt-2 flex justify-center gap-3">
      <UButton
        color="error"
        variant="outline"
        type="button"
        data-test="cancel-button"
        label="Cancel"
        @click="clear"
      />
      <UButton
        type="submit"
        :loading="loadingApprove"
        :disabled="loadingApprove"
        color="primary"
        data-test="approve-button"
        label="Approve"
      />
    </div>
  </UForm>
</template>

<script setup lang="ts">
import { type CalendarDate, getLocalTimeZone, today } from '@internationalized/date'
import { computed, reactive, shallowRef, watch } from 'vue'
import { expenseApprovalTokens, isExpenseApprovalTokenAllowed } from '@/utils/expenses/tokenPolicy'
import MemoField from '@/components/forms/MemoField.vue'
import SelectMemberWithTokenInput from '@/components/ui/inputs/SelectMemberWithTokenInput.vue'
import type { User } from '@/types'
import { isAddress } from 'viem'
import { useExpenseAccountSupportedTokens } from '@/composables/expenseAccount/reads'
import { z } from 'zod'

const props = defineProps<{
  loadingApprove: boolean
  isBodAction: boolean
  formData: Array<{ name: string; address: string }>
  users: User[]
  errorMessage?: string
}>()

// Dates are kept in shallowRef to avoid Vue's reactive proxy breaking
// the nominal CalendarDate type (which uses #private class fields).
const startDate = shallowRef<CalendarDate | null>(null)
const endDate = shallowRef<CalendarDate | null>(null)
/** Closed once a start day is picked, so the calendar never covers the End Date picker. */
const isStartDateOpen = shallowRef(false)

const state = reactive({
  input: { name: '', address: '', token: '' },
  description: '',
  amount: 0,
  frequencyType: 0,
  customFrequencyDays: 7,
  memo: ''
})

const { data: supportedTokens, error: supportedTokensError } = useExpenseAccountSupportedTokens()
const supportedTokenAddresses = computed(() =>
  Array.isArray(supportedTokens.value)
    ? supportedTokens.value.filter((address): address is string => typeof address === 'string')
    : undefined
)
const tokenOptions = computed(() =>
  expenseApprovalTokens(supportedTokenAddresses.value).map((token) => ({
    value: token.address,
    label: token.symbol === 'SepoliaETH' ? 'SepETH' : token.symbol
  }))
)

watch(supportedTokenAddresses, () => {
  if (
    state.input.token &&
    !isExpenseApprovalTokenAllowed(state.input.token, supportedTokenAddresses.value)
  ) {
    state.input.token = ''
  }
})

// UForm :state needs all schema keys present for error binding.
const formState = computed(() => ({ ...state, startDate: startDate.value, endDate: endDate.value }))

const todayDate = today(getLocalTimeZone())

const frequencyTypes = [
  { value: 0, label: 'One Time' },
  { value: 1, label: 'Daily' },
  { value: 2, label: 'Weekly' },
  { value: 3, label: 'Monthly' },
  { value: 4, label: 'Custom' }
]

const customFrequencyInSeconds = computed(() => state.customFrequencyDays * 24 * 60 * 60)

const schema = computed(() =>
  z.object({
    input: z.object({
      address: z
        .string()
        .min(1, 'Address is required')
        .refine((v) => isAddress(v), 'Invalid wallet address'),
      token: z
        .string()
        .min(1, 'Token is required')
        .refine(
          (token) => !token || isExpenseApprovalTokenAllowed(token, supportedTokenAddresses.value),
          'Token is not supported by this Expense Account'
        )
    }),
    description: z
      .string()
      .refine((v) => !props.isBodAction || v.length > 0, 'Description is required'),
    amount: z.number().refine((v) => v > 0, 'Amount must be greater than zero'),
    customFrequencyDays: z
      .number()
      .refine(
        (v) => state.frequencyType !== 4 || v >= 1,
        'Custom frequency must be at least 1 day'
      ),
    startDate: z.custom<CalendarDate | null>().superRefine((v, ctx) => {
      if (!v) {
        ctx.addIssue({ code: 'custom', message: 'Start date is required' })
        return z.NEVER
      }
      if (v.compare(today(getLocalTimeZone())) < 0) {
        ctx.addIssue({ code: 'custom', message: 'Start date must be today or in the future' })
      }
    }),
    endDate: z.custom<CalendarDate | null>().superRefine((v, ctx) => {
      if (!v) {
        ctx.addIssue({ code: 'custom', message: 'End date is required' })
        return z.NEVER
      }
      if (startDate.value && v.compare(startDate.value) <= 0) {
        ctx.addIssue({ code: 'custom', message: 'End date must be after start date' })
      }
    })
  })
)

const emit = defineEmits(['closeModal', 'approveUser', 'searchUsers'])

const clear = () => {
  state.input = { name: '', address: '', token: '' }
  state.description = ''
  state.amount = 0
  state.frequencyType = 0
  state.customFrequencyDays = 7
  state.memo = ''
  startDate.value = null
  endDate.value = null
  emit('closeModal')
}

const handleSubmit = () => {
  const budgetLimit = {
    approvedAddress: state.input.address,
    amount: state.amount,
    frequencyType: state.frequencyType,
    customFrequency: state.frequencyType === 4 ? customFrequencyInSeconds.value : 0,
    startDate: startDate.value
      ? Math.floor(startDate.value.toDate(getLocalTimeZone()).getTime() / 1000)
      : 0,
    endDate: endDate.value
      ? Math.floor(endDate.value.toDate(getLocalTimeZone()).getTime() / 1000)
      : 0,
    tokenAddress: state.input.token
  }

  emit('approveUser', budgetLimit, state.memo.trim())
}
</script>
