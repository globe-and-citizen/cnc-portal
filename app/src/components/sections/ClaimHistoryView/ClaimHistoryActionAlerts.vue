<template>
  <UCard data-test="action-alerts">
    <div class="flex flex-col gap-4">
      <!-- Submit Claims Alert (for member's own view) -->
      <UAlert
        v-if="memberAddress === userSession.address"
        color="info"
        variant="soft"
        icon="heroicons:information-circle"
        :description="claimSubmitMessage"
      >
        <template #actions>
          <template v-if="hasWage">
            <SubmitClaims
              ref="submitClaimsRef"
              :weekly-claim="weeklyClaim"
              :signed-week-starts="signedWeekStarts"
              :selected-week-start="selectedWeekStart"
              :maximum-hours-per-day="userWage?.maximumHoursPerDay"
              :existing-claims="weeklyClaim?.claims"
            />
            <SubmitWeeklyGoals
              :weekly-claim="weeklyClaim"
              :selected-week-start="selectedWeekStart"
            />
          </template>
          <template v-else>
            <UButton
              color="success"
              size="sm"
              :disabled="true"
              data-test="submit-claim-disabled-button"
            >
              Submit Claim
            </UButton>
            <UButton
              color="neutral"
              variant="subtle"
              size="sm"
              icon="i-lucide-target"
              :disabled="true"
              data-test="submit-weekly-goals-disabled-button"
            >
              Submit Weekly Goals
            </UButton>
          </template>
        </template>
      </UAlert>

      <!-- Approve Claims Alert (for owner view) -->
      <UAlert
        v-if="weeklyClaim && !weeklyClaim.signature"
        color="info"
        variant="soft"
        icon="heroicons:information-circle"
        :description="
          weeklyClaim?.weekStart === currentWeekStart
            ? 'You cannot approve the current week claim, wait until the week is over'
            : weeklyClaim?.weekStart === nextWeekStart
              ? 'You cannot approve the next week claim, wait until the week is over'
              : 'As the owner of the Cash Remuneration contract, you can approve this claim'
        "
      >
        <template #actions>
          <CRSigne
            v-if="weeklyClaim.claims.length > 0"
            :disabled="
              weeklyClaim.weekStart === currentWeekStart || weeklyClaim.weekStart === nextWeekStart
            "
            :weekly-claim="weeklyClaim"
          />
        </template>
      </UAlert>

      <!-- Withdraw Claims Alert (for signed claims) -->
      <UAlert
        v-if="
          weeklyClaim &&
          (weeklyClaim.status == 'signed' || weeklyClaim.status == 'withdrawn') &&
          userSession.address === weeklyClaim.wage.userAddress
        "
        color="info"
        variant="soft"
        icon="heroicons:information-circle"
        :description="
          weeklyClaim.status == 'withdrawn'
            ? 'You have withdrawn your weekly claim.'
            : 'Your weekly claim has been approved. You can now withdraw it.'
        "
      >
        <template #actions>
          <CRWithdrawClaim
            v-if="weeklyClaim.claims.length > 0"
            :disabled="weeklyClaim.status == 'withdrawn'"
            :weekly-claim="weeklyClaim"
          />
        </template>
      </UAlert>
    </div>
  </UCard>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useGetTeamWagesQuery, useGetTeamWeeklyClaimsQuery } from '@/queries'
import type { Address } from 'viem'
import CRSigne from '../CashRemunerationView/CRSigne.vue'
import CRWithdrawClaim from '../CashRemunerationView/CRWithdrawClaim.vue'
import SubmitClaims from '../CashRemunerationView/SubmitClaims.vue'
import SubmitWeeklyGoals from '../CashRemunerationView/SubmitWeeklyGoals.vue'
import type { WeeklyClaim } from '@/types'
import dayjs from 'dayjs'
import isoWeek from 'dayjs/plugin/isoWeek'
import { useTeamStore } from '@/stores'
import { useUserSession } from '@/composables/useUserSession'
import utc from 'dayjs/plugin/utc'

dayjs.extend(utc)
dayjs.extend(isoWeek)

interface Props {
  weeklyClaim?: WeeklyClaim
  memberAddress: Address
  selectedWeekStart: string
}

const props = defineProps<Props>()

const teamStore = useTeamStore()
const userSession = useUserSession()
const toast = useToast()

const { data: teamWageData, error: teamWageDataError } = useGetTeamWagesQuery({
  queryParams: { teamId: computed(() => teamStore.currentTeamId) }
})

const { data: memberWeeklyClaims } = useGetTeamWeeklyClaimsQuery({
  queryParams: {
    teamId: computed(() => teamStore.currentTeamId),
    userAddress: computed(() => props.memberAddress)
  }
})

const userWage = computed(() =>
  teamWageData.value?.find((wage) => wage.userAddress === userSession.address)
)

const hasWage = computed(() => !!userWage.value)

watch(teamWageDataError, (newVal) => {
  if (newVal) {
    toast.add({ title: 'Failed to fetch user wage data', color: 'error' })
  }
})

const currentWeekStart = dayjs().utc().startOf('isoWeek').toISOString()
const nextWeekStart = dayjs().utc().add(1, 'week').startOf('isoWeek').toISOString()

type SubmitClaimsExposed = {
  openModalForDay: (dayIso: string) => void
}

const submitClaimsRef = ref<SubmitClaimsExposed | null>(null)

const claimSubmitMessage = computed(() => {
  if (hasWage.value && props.weeklyClaim && props.weeklyClaim?.status !== 'pending') {
    return `This week claim is already ${props.weeklyClaim?.status}, you cannot submit new claims`
  }

  if (hasWage.value) {
    return 'You have a wage so you can submit your claim'
  }

  return 'You need to have a wage set up to submit claims'
})

// Current signed weeks for disabling dates in claim form
const signedWeekStarts = computed(() => {
  return (
    memberWeeklyClaims.value?.data
      ?.filter((weeklyClaim) => weeklyClaim.status === 'signed' || weeklyClaim.signature)
      .map((weeklyClaim) => weeklyClaim.weekStart) ?? []
  )
})

const openSubmitClaimForDay = (dayIso: string) => {
  submitClaimsRef.value?.openModalForDay(dayIso)
}

defineExpose({
  openSubmitClaimForDay
})
</script>
