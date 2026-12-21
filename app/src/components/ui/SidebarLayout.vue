<template>
  <UDashboardSidebar
    collapsible
    resizable
    class="bg-default"
    :ui="{ root: 'min-w-24', footer: 'border-t border-default' }"
  >
    <template #header="{ collapsed }">
      <div class="group relative cursor-pointer p-3">
        <img
          v-show="!collapsed"
          src="../../assets/Logo.png"
          alt="CNC Portal"
          class="relative w-full"
        />
        <img
          v-show="collapsed"
          src="../../assets/LogoWithoutText.png"
          alt="CNC Portal"
          class="relative w-full transition-transform duration-300 hover:scale-110"
        />
      </div>
    </template>

    <template #default="{ collapsed }">
      <!-- TODO: Enable search for later -->
      <!-- <UButton
        :label="collapsed ? undefined : 'Search...'"
        icon="i-lucide-search"
        color="neutral"
        variant="outline"
        block
        
        :square="collapsed"
      >
        <template v-if="!collapsed" #trailing>
          <div class="flex items-center gap-0.5 ms-auto">
            <UKbd value="meta" variant="subtle" />
            <UKbd value="K" variant="subtle" />
          </div>
        </template>
      </UButton> -->

      <UNavigationMenu
        :collapsed="collapsed"
        :items="items"
        orientation="vertical"
        :model-value="openSections"
        :ui="{
          list: 'flex flex-col gap-2',
          link: 'text-md gap-3 px-4 py-3 rounded-xl',
          linkLeadingIcon: 'size-6'
        }"
        @update:model-value="onMenuToggle"
      />
    </template>

    <template #footer="{ collapsed }">
      <!-- User Meta -->
      <UModal
        v-model:open="open"
        title="Update User Data"
        description="Edit your profile information used across the application."
      >
        <div
          class="bg-muted flex w-full cursor-pointer flex-row justify-start gap-4 rounded-xl p-4 shadow-xs transition-all duration-300"
          data-test="edit-user-card"
          :class="{ 'justify-center': collapsed }"
          @click="open = true"
        >
          <div role="button" class="group relative">
            <div class="relative h-11 w-11 overflow-hidden rounded-full ring-2 ring-white/50">
              <img
                alt="User Avatar"
                :src="
                  currentUser?.imageUrl ||
                  'https://img.daisyui.com/images/stock/photo-1534528741775-53994a69daeb.webp'
                "
                class="h-full w-full object-cover"
              />
            </div>
          </div>
          <div v-if="!collapsed" class="flex flex-col text-gray-600">
            <p class="line-clamp-1 text-sm font-bold" data-test="user-name">
              {{ currentUser?.name || 'User' }}
            </p>
            <p class="text-sm" data-test="formatted-address">
              {{ formatedUserAddress }}
            </p>
          </div>
        </div>

        <template #body>
          <EditUserForm />
        </template>
      </UModal>
    </template>
  </UDashboardSidebar>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { formatAddress } from '@/utils/format'
import { useGetUserQuery } from '@/queries/user.queries'
import { useSidebarNavItems } from '@/composables/useSidebarNavItems'
import { useUserSession } from '@/composables/useUserSession'

const userSession = useUserSession()
const { data: currentUser } = useGetUserQuery({
  pathParams: { address: () => userSession.address || undefined }
})

const open = ref(false)

const items = useSidebarNavItems()

// Controlled accordion so every parent menu follows one rule: the section of
// the page you're on is open, the others are closed. `defaultOpen` on the items
// marks that active section; navigating re-asserts it, and a manual click opens
// only the clicked section (one open at a time).
const activeOpen = computed<string[]>(() =>
  items.value
    .flat()
    .filter((item) => item.defaultOpen && typeof item.value === 'string')
    .map((item) => item.value as string)
)

const openSections = ref<string[]>(activeOpen.value)
watch(activeOpen, (value) => {
  openSections.value = value
})

function onMenuToggle(value: unknown): void {
  if (!Array.isArray(value)) return
  // Keep only the newly expanded section so a single one stays open at a time.
  const added = (value as string[]).find((v) => !openSections.value.includes(v))
  openSections.value = added ? [added] : []
}

const formatedUserAddress = computed(() => formatAddress(userSession.address))
</script>

<style scoped></style>
