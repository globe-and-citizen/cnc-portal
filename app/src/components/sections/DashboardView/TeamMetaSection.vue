<template>
  <div class="flex w-full justify-between gap-5">
    <UCollapsible
      class="w-full rounded-md border"
      :class="`${isOwner ? 'bg-green-100' : 'bg-blue-100'}`"
      :ui="{ content: 'px-4 pb-4' }"
      :unmount-on-hide="false"
    >
      <button
        type="button"
        class="flex w-full items-center justify-between px-4 py-3 text-xl font-medium"
        data-test="team-meta-toggle"
      >
        <div class="flex items-center justify-center">
          <h2 class="pl-5">{{ currentTeam?.name }}</h2>
          <UBadge
            v-if="currentTeam?.ownerAddress == address"
            size="lg"
            color="primary"
            variant="solid"
            class="ml-2 flex items-center justify-center"
          >
            Owner
          </UBadge>
          <UBadge v-else size="sm" color="secondary" variant="solid" class="ml-2">Employee</UBadge>
        </div>
        <UIcon
          name="i-lucide-chevron-down"
          class="size-5 shrink-0 transition-transform duration-200 group-data-[state=open]:rotate-180"
        />
      </button>
      <template #content>
        <p class="pl-5">{{ currentTeam?.description }}</p>
        <div class="mt-5 flex flex-row items-center justify-center gap-2 pl-5">
          <TeamMetaUpdateModal v-if="isOwner" />
          <TeamMetaArchiveModal v-if="isOwner" :current-team="currentTeam" />
          <TeamMetaVisibilityModal :current-team="currentTeam" />
          <TeamMetaDeleteModal v-if="isOwner" :current-team="currentTeam" />
        </div>
      </template>
    </UCollapsible>
  </div>
</template>

<script setup lang="ts">
import TeamMetaArchiveModal from './TeamMetaArchiveModal.vue'
import TeamMetaDeleteModal from './TeamMetaDeleteModal.vue'
import TeamMetaUpdateModal from './TeamMetaUpdateModal.vue'
import TeamMetaVisibilityModal from './TeamMetaVisibilityModal.vue'
import { computed } from 'vue'
import { useTeamStore } from '@/stores'
import { useUserSession } from '@/composables/useUserSession'

const teamStore = useTeamStore()
const currentTeam = computed(() => teamStore.currentTeamMeta.data)
const { address } = useUserSession()
const isOwner = computed(() => currentTeam.value?.ownerAddress === address)
</script>
