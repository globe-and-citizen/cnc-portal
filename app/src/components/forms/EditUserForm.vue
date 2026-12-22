<template>
  <UForm
    :schema="userSchema"
    :state="userCopy"
    class="flex flex-col gap-5 overflow-hidden"
    data-test="edit-user-modal"
    @submit="submitForm"
  >
    <!-- Wallet Address -->
    <UAlert
      color="neutral"
      variant="soft"
      icon="i-heroicons-wallet"
      title="Wallet Address"
      class="mb-2"
    >
      <template #description>
        <div class="flex items-center gap-2">
          <UTooltip text="Click to see address in block explorer">
            <span
              class="hover:text-primary cursor-pointer transition-colors"
              data-test="user-address"
              @click="openExplorer(userSession.address)"
            >
              {{ userSession.address }}
            </span>
          </UTooltip>
          <UTooltip :text="copied ? 'Copied!' : 'Click to copy address'">
            <UButton
              v-if="isSupported && !copied"
              icon="i-heroicons-clipboard-document"
              color="neutral"
              variant="ghost"
              size="xs"
              square
              data-test="copy-address-icon"
              @click="copy(userSession.address)"
            />
            <UButton
              v-if="copied"
              icon="i-heroicons-check"
              color="success"
              variant="ghost"
              size="xs"
              square
              data-test="copied-icon"
            />
          </UTooltip>
        </div>
      </template>
    </UAlert>

    <!-- Input Name -->
    <UFormField label="Name" name="name" required class="w-full">
      <UInput
        v-model="userCopy.name"
        type="text"
        placeholder="John Doe"
        data-test="name-input"
        class="w-full"
      />
    </UFormField>

    <!-- Currency -->
    <UFormField label="Default Currency" name="currency" class="w-full">
      <USelect
        v-if="LIST_CURRENCIES && LIST_CURRENCIES.length"
        v-model="selectedCurrency"
        :items="currencyOptions"
        data-test="currency-select"
        class="w-full"
        @change="handleCurrencyChange"
      />
    </UFormField>

    <!-- Upload -->
    <ProfileImageUpload
      :model-value="userCopy.imageUrl"
      @update:model-value="($event) => (userCopy.imageUrl = $event)"
    />

    <!-- Error Alert -->
    <UAlert
      v-if="userUpdateError"
      color="error"
      variant="soft"
      icon="i-heroicons-x-circle"
      title="Failed to update user"
      description="An error occurred while updating your profile. Please try again."
      data-test="error-alert"
    />

    <!-- Submit Button -->
    <div class="flex justify-end gap-2">
      <UButton
        v-if="hasChanges"
        color="primary"
        type="submit"
        :loading="userIsUpdating"
        :disabled="userIsUpdating"
        data-test="submit-edit-user"
      >
        Save Changes
      </UButton>
    </div>
  </UForm>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import type { FormSubmitEvent } from '@nuxt/ui'
import { LIST_CURRENCIES } from '@/constant'
import { NETWORK } from '@/constant'
import ProfileImageUpload from '@/components/forms/ProfileImageUpload.vue'
import { useClipboard } from '@vueuse/core'
import { useCurrencyStore } from '@/stores'
import { useGetUserQuery } from '@/queries/user.queries'
import { useUpdateUserMutation } from '@/queries/user.queries'
import { useUserSession } from '@/composables/useUserSession'
import { z } from 'zod'

// Stores
const currencyStore = useCurrencyStore()
const toast = useToast()
const userSession = useUserSession()
const { data: currentUser } = useGetUserQuery({
  pathParams: { address: () => userSession.address || undefined }
})
const selectedCurrency = ref<string>(currencyStore.localCurrency?.code)

// Zod validation schema
const userSchema = z.object({
  name: z
    .string({ message: 'Name is required' })
    .min(3, 'Name must be at least 3 characters')
    .max(100, 'Name cannot exceed 100 characters'),
  imageUrl: z.string().optional()
})

type UserSchema = z.output<typeof userSchema>

// Form state
const userCopy = reactive<Partial<UserSchema>>({
  name: '',
  imageUrl: ''
})

const profileInitialized = ref(false)
watch(
  currentUser,
  (profile) => {
    if (!profile || profileInitialized.value) return
    profileInitialized.value = true
    userCopy.name = profile.name || ''
    userCopy.imageUrl = profile.imageUrl || ''
  },
  { immediate: true }
)

// Currency options for USelect
const currencyOptions = computed(() =>
  LIST_CURRENCIES.map((currency) => ({
    label: currency.code,
    value: currency.code
  }))
)

// Computed property to check if name or image has changed
const hasChanges = computed(() => {
  return (
    userCopy.name !== (currentUser.value?.name || '') ||
    userCopy.imageUrl !== (currentUser.value?.imageUrl || '')
  )
})

const {
  mutateAsync: updateUser,
  isPending: userIsUpdating,
  isError: userUpdateError
} = useUpdateUserMutation()

const submitForm = async (event: FormSubmitEvent<UserSchema>) => {
  try {
    const updatedUser = await updateUser({
      pathParams: { address: userSession.address },
      body: {
        name: event.data.name,
        imageUrl: event.data.imageUrl
      }
    })

    if (updatedUser) {
      toast.add({ title: 'User updated', color: 'success' })
      userCopy.name = updatedUser.name || ''
      userCopy.imageUrl = updatedUser.imageUrl || ''
    }
  } catch {
    toast.add({ title: 'Failed to update user', color: 'error' })
  }
}

// Clipboard
const { copy, copied, isSupported } = useClipboard()

// Explorer
const openExplorer = (address: string) => {
  window.open(`${NETWORK.blockExplorerUrl}/address/${address}`, '_blank')
}

const handleCurrencyChange = () => {
  currencyStore.setCurrency(selectedCurrency.value)
  toast.add({ title: 'Currency updated', color: 'success' })
}
</script>
