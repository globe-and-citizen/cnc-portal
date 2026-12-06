<template>
  <div>
    <UModal
      v-model:open="showModal"
      :title="`Set Wage for ${props.member.name}`"
      description="Configure standard and optional overtime rates for this member."
      :ui="{
        footer: 'justify-between',
        content: 'rounded-2xl'
      }"
    >
      <UTooltip
        :text="setWageTooltip"
        :content="{
          side: 'top'
        }"
      >
        <UButton
          size="lg"
          color="success"
          data-test="set-wage-button"
          :disabled="isWriteDisabled || wage?.disabled"
          label="Set Wage"
          @click="showModal = true"
        />
      </UTooltip>

      <template #body>
        <div class="mt-1 space-y-4">
          <UStepper v-model="currentStep" :items="items" />

          <SetMemberWageStandardStep
            v-if="currentStep === 0"
            v-model:wage-data="wageData"
            :is-pending="isPending"
            :wage="props.wage"
            :error-message="errorMessage"
            @validated="onStandardSubmit"
            @cancel="handleCancel"
            @reset="wageData = initialWage()"
          />

          <SetMemberWageOvertimeStep
            v-else
            v-model:wage-data="wageData"
            :is-pending="isPending"
            :error-message="errorMessage"
            @validated="submitWage"
            @back="currentStep = 0"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import {
  DEFAULT_MAXIMUM_HOURS_PER_DAY,
  buildRatePayload,
  normalizeRatePerHour
} from '@/utils/wages/model'
import type { Member, Wage, WageWithForm } from '@/types'
import { computed, ref, watch } from 'vue'
import type { AxiosError } from 'axios'
import SetMemberWageOvertimeStep from './SetMemberWageOvertimeStep.vue'
import SetMemberWageStandardStep from './SetMemberWageStandardStep.vue'
import type { StepperItem } from '@nuxt/ui'
import { getAxiosErrorMessage } from '@/utils/errors/http'
import { useSetMemberWageMutation } from '@/queries/wage.queries'
import { useTeamWriteGuard } from '@/composables/useTeamWriteGuard'

const currentStep = ref(0)

const props = defineProps<{
  member: Partial<Member>
  teamId: number | string
  wage?: Wage
}>()

const showModal = ref(false)

const initialWage = (): WageWithForm => {
  return props.wage
    ? {
        ...props.wage,
        maximumHoursPerDay: props.wage.maximumHoursPerDay ?? DEFAULT_MAXIMUM_HOURS_PER_DAY,
        ratePerHour: normalizeRatePerHour(props.wage.ratePerHour),
        overtimeRatePerHour: normalizeRatePerHour(props.wage.overtimeRatePerHour),
        enableOvertimeRules: props.wage.overtimeRatePerHour
          ? props.wage.overtimeRatePerHour.some((rate) => rate.amount > 0)
          : false
      }
    : {
        id: 0,
        teamId: 0,
        userAddress: '',
        disabled: false,
        ratePerHour: normalizeRatePerHour(),
        overtimeRatePerHour: normalizeRatePerHour(),
        enableOvertimeRules: false,
        maximumHoursPerWeek: 0,
        maximumHoursPerDay: DEFAULT_MAXIMUM_HOURS_PER_DAY,
        nextWageId: null,
        createdAt: '',
        updatedAt: ''
      }
}

const wageData = ref<WageWithForm>(initialWage())

const items = computed<StepperItem[]>(() =>
  wageData.value.enableOvertimeRules
    ? [{ title: 'Standard wage' }, { title: 'Overtime wage' }]
    : [{ title: 'Standard wage' }]
)

const toast = useToast()
const { isWriteDisabled, archivedTooltip } = useTeamWriteGuard()

const setWageTooltip = computed(() => {
  if (archivedTooltip.value) return archivedTooltip.value
  if (props.wage?.disabled) return 'Resume this wage before making changes'
  return undefined
})

const {
  mutate: executeSetWage,
  error: setWageError,
  isPending,
  reset: resetSetWageMutation
} = useSetMemberWageMutation()

const errorMessage = computed(() => {
  if (!setWageError.value) return undefined
  return getAxiosErrorMessage(setWageError.value, 'Error setting wage')
})

const handleCancel = () => {
  showModal.value = false
  currentStep.value = 0
}

// Reset form state whenever the modal is closed
watch(
  () => showModal.value,
  (isOpen) => {
    if (!isOpen) {
      resetSetWageMutation()
      wageData.value = initialWage()
      currentStep.value = 0
    }
  },
  { flush: 'post' }
)

const submitWage = () => {
  if (isPending.value) return
  executeSetWage(
    {
      body: {
        teamId: props.teamId,
        userAddress: props.member.address || '',
        ratePerHour: buildRatePayload(wageData.value.ratePerHour),
        overtimeRatePerHour: wageData.value.enableOvertimeRules
          ? buildRatePayload(wageData.value.overtimeRatePerHour)
          : null,
        maximumOvertimeHoursPerWeek: wageData.value.enableOvertimeRules
          ? Number(wageData.value.maximumOvertimeHoursPerWeek ?? 0)
          : null,
        maximumHoursPerWeek: Number(wageData.value.maximumHoursPerWeek),
        maximumHoursPerDay: Number(wageData.value.maximumHoursPerDay)
      }
    },
    {
      onSuccess: () => {
        toast.add({ title: 'Wage updated successfully', color: 'success' })
        handleCancel()
      },
      onError: (error: AxiosError) => {
        console.error('Error setting member wage:', error)
      }
    }
  )
}

const onStandardSubmit = () => {
  if (wageData.value.enableOvertimeRules) {
    currentStep.value = 1
  } else {
    submitWage()
  }
}
</script>
