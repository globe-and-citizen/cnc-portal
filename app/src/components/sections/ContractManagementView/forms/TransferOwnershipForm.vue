<template>
  <div class="flex flex-col gap-5">
    <!-- Step 1: Select Owner -->
    <div v-if="currentStep === 1 && !isBodAction" data-test="step-1">
      <p class="mt-4">Do you want to transfer ownership to the BOD or to a member?</p>
      <hr class="mt-6" />

      <!-- Selectable Cards Container -->
      <div class="mt-6 flex gap-4">
        <!-- BOD Card -->
        <OwnershipRecipientOptionCard
          label="Transfer to BOD"
          :is-selected="selectedOption === 'bod'"
          icon="heroicons:user-group-solid"
          @selected="selectedOption = 'bod'"
        />

        <!-- Member Card -->
        <OwnershipRecipientOptionCard
          label="Transfer to Member"
          :is-selected="selectedOption === 'member'"
          icon="heroicons:user-solid"
          @selected="selectedOption = 'member'"
        />
      </div>
    </div>

    <div v-if="currentStep === 2">
      <!-- Transfer to BOD -->
      <div v-if="selectedOption === 'bod'" data-test="step-2">
        <span class="mb-6 text-xl font-bold">Recap of the transfer ownership</span>
        <p class="mt-4">
          You will transfer ownership to the BOD. Only the members of the BOD will be able to manage
          this contract.
        </p>
        <hr class="mt-6" />
      </div>

      <!-- Transfer to Member -->
      <div v-else-if="selectedOption === 'member'" data-test="step-3">
        <h2>Select member</h2>

        <UAlert
          v-if="isBodAction"
          title="Info"
          description="This will create a BOD action which requires approval from at least half of the BOD members."
          icon="i-lucide-info"
          color="info"
          variant="soft"
          data-test="bod-action-alert"
        />

        <div class="h-20">
          <UserIdentity
            v-if="input.address"
            class="bg-muted grow rounded-lg p-4 hover:cursor-pointer"
            :user="input"
          />
        </div>
        <p class="mt-4">Select the member address to transfer ownership.</p>
        <hr class="mt-6" />
        <SelectMemberInput
          v-model="input"
          :hidden-members="[]"
          show-on-focus
          member-scope="team-members"
          @select-member="selectMember"
        />
        <UAlert v-if="addressError" color="error" :description="addressError" class="mt-2" />
      </div>
    </div>

    <!-- Navigation Buttons -->
    <div v-if="currentStep == 1" class="mt-6">
      <UButton color="primary" class="w-full" data-test="next-button" @click="handleContinue">
        Continue
      </UButton>
    </div>
    <div
      v-if="currentStep == 2"
      class="mt-6 flex"
      :class="{ 'justify-end': isBodAction, 'justify-between': !isBodAction }"
    >
      <UButton v-if="!isBodAction" color="error" data-test="back-button" @click="currentStep--">
        <span><IconifyIcon icon="heroicons:arrow-left" /></span> Back
      </UButton>
      <UButton
        :loading="loading"
        color="primary"
        data-test="transfer-ownership-button"
        :disabled="loading"
        @click="handleTransferOwnership"
      >
        Transfer Ownership
      </UButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { type Address, isAddress } from 'viem'
import { onMounted, ref } from 'vue'
import { Icon as IconifyIcon } from '@iconify/vue'
import OwnershipRecipientOptionCard from '../OwnershipRecipientOptionCard.vue'
import SelectMemberInput from '@/components/ui/inputs/SelectMemberInput.vue'
import type { User } from '@/types'
import UserIdentity from '@/components/ui/UserIdentity.vue'
import { onClickOutside } from '@vueuse/core'
import { useTeamStore } from '@/stores'
import { z } from 'zod'

const props = defineProps<{ loading: boolean; isBodAction: boolean }>()
const emits = defineEmits(['transfer-ownership'])
const teamStore = useTeamStore()

// Refs
const selectedOption = ref<'bod' | 'member' | null>(null)
const formRef = ref<HTMLElement | null>(null)
const input = ref({ name: '', address: '' })
const currentStep = ref(1)
const addressError = ref('')

const addressSchema = z.string().refine((v) => selectedOption.value !== 'member' || isAddress(v), {
  message: 'Invalid address'
})

// Functions
const selectMember = (user: User) => {
  //@ts-expect-error: Type mismatch
  input.value = { name: user.name, address: user.address, imageUrl: user.imageUrl }
  addressError.value = ''
}

const handleContinue = () => {
  if (currentStep.value < 3) {
    currentStep.value++
  }
}

const handleTransferOwnership = () => {
  const result = addressSchema.safeParse(input.value.address)
  if (!result.success) {
    addressError.value = result.error.message
    return
  }
  addressError.value = ''
  if (selectedOption.value === 'member') {
    emits('transfer-ownership', input.value.address as Address)
  } else if (selectedOption.value === 'bod') {
    emits('transfer-ownership', teamStore.getContractAddressByType('BoardOfDirectors'))
  }
}

// Lifecycle Hooks
onMounted(() => {
  if (props.isBodAction) {
    currentStep.value = 2
    selectedOption.value = 'member'
  }
  onClickOutside(formRef, () => {})
})
</script>
