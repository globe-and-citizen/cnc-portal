<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-col gap-3 md:flex-row md:items-center">
      <h2 v-if="hasVisibleTeams">{{ route.meta.name }}</h2>
      <div
        v-if="!teamsError && !teamsAreFetching"
        class="flex items-center gap-3 md:ml-auto"
        data-test="team-visibility-toggles"
      >
        <span class="text-muted text-sm">Show also</span>
        <div
          class="border-default bg-default/70 inline-flex items-center rounded-full border px-2 py-1 shadow-xs"
        >
          <div class="flex items-center gap-2 px-2">
            <USwitch
              v-model="showHidden"
              size="sm"
              :ui="{ base: showHidden ? 'data-[state=checked]:bg-success  ' : '' }"
              data-test="toggle-show-hidden"
            />
            <UIcon
              name="i-tabler-eye-off"
              class="size-4 transition-colors"
              :class="showHidden ? 'text-success' : 'text-muted'"
            />
            <span
              class="text-sm font-medium transition-colors"
              :class="showHidden ? 'text-success' : 'text-muted'"
              >Hidden</span
            >
          </div>
          <div class="bg-default/70 mx-1 h-6 w-px" />
          <div class="flex items-center gap-2 px-2">
            <USwitch
              v-model="showArchived"
              size="sm"
              :ui="{ base: showArchived ? 'data-[state=checked]:bg-warning' : '' }"
              data-test="toggle-show-archived"
            />
            <UIcon
              name="i-tabler-archive"
              class="size-4 transition-colors"
              :class="showArchived ? 'text-warning' : 'text-muted'"
            />
            <span
              class="text-sm font-medium transition-colors"
              :class="showArchived ? 'text-warning' : 'text-muted'"
              >Archived</span
            >
          </div>
        </div>
      </div>
    </div>
    <!-- Loader -->
    <div v-if="teamsAreFetching" class="flex gap-3" data-test="loader">
      <div v-for="i in 4" :key="i" class="flex w-1/4 flex-col gap-4">
        <USkeleton class="h-32 w-full" />
        <USkeleton class="h-4 w-28" />
        <USkeleton class="h-4 w-full" />
        <USkeleton class="h-4 w-full" />
      </div>
    </div>

    <!-- Empty team or Error -->
    <div
      v-if="teamsError || (!teamsAreFetching && Array.isArray(teams) && teams.length === 0)"
      class="animate-fade-in flex flex-col items-center"
    >
      <img src="../../assets/login-illustration.png" alt="Login illustration" width="300" />

      <span
        v-if="
          !teamsError && Array.isArray(teams) && teams.length === 0 && !showHidden && !showArchived
        "
        class="my-4 text-sm font-bold text-gray-500"
        data-test="empty-state"
      >
        You are currently not a part of any team, <strong>{{ currentUser?.name }}</strong> . Create
        a new team now!
      </span>

      <UAlert
        v-if="teamsError"
        color="warning"
        variant="soft"
        description="We are unable to retrieve your teams. Please try again in some time."
        data-test="error-state"
      />
    </div>

    <!-- Teams List — the create tile is the last cell, so it stays reachable
         even before the first team exists -->
    <div
      v-if="!teamsError && !teamsAreFetching"
      class="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] items-stretch gap-6"
      data-test="team-list"
    >
      <TeamCard
        v-for="team in teams"
        :key="team.id"
        :team="team"
        :treasury="treasuryFor(team)"
        :to="{ name: 'show-team', params: { id: team.id } }"
        :data-test="`team-card-${team.id}`"
        class="cursor-pointer transition duration-300 hover:-translate-y-0.5 hover:shadow-md"
        @update="openAction(team, 'update')"
        @archive="openAction(team, 'archive')"
        @hide="openAction(team, 'hide')"
        @delete="openAction(team, 'delete')"
        @toggle-favorite="toggleFavorite(team)"
      />

      <div class="flex" data-test="add-team-button">
        <UModal
          v-model:open="openModal"
          title="Create Company"
          description="Create Your Company Step By Step"
          :ui="{ content: 'w-full' }"
        >
          <AddTeamCard
            data-test="add-team-card"
            class="animate-fade-in w-full cursor-pointer transition duration-300 hover:-translate-y-0.5"
            @click="openModal = true"
          />

          <template #body>
            <AddTeamForm @done="() => (openModal = false)" />
          </template>
        </UModal>
      </div>
    </div>

    <!-- Card actions. One modal per action, retargeted at whichever card raised
         it: these are the dashboard's own modals, which default to the open
         team — a list has none, so the team is passed explicitly. -->
    <TeamMetaUpdateModal
      v-model:open="updateIsOpen"
      :current-team="actionTeam"
      :team-id="actionTeam?.id"
      :with-trigger="false"
    />
    <TeamMetaArchiveModal
      v-model:open="archiveIsOpen"
      :current-team="actionTeam"
      :team-id="actionTeam?.id"
      :with-trigger="false"
    />
    <TeamMetaVisibilityModal
      v-model:open="visibilityIsOpen"
      :current-team="actionTeam"
      :team-id="actionTeam?.id"
      :with-trigger="false"
    />
    <TeamMetaDeleteModal
      v-model:open="deleteIsOpen"
      :current-team="actionTeam"
      :team-id="actionTeam?.id"
      :with-trigger="false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useGetTeamsQuery, useUpdateTeamMutation } from '@/queries/team.queries'
import { useRoute, useRouter } from 'vue-router'
import AddTeamCard from '@/components/sections/TeamView/AddTeamCard.vue'
import AddTeamForm from '@/components/sections/TeamView/forms/AddTeamForm.vue'
import { EMPTY_VALUE } from '@/utils/format'
import type { Team } from '@/types/team'
import TeamCard from '@/components/sections/TeamView/TeamCard.vue'
import TeamMetaArchiveModal from '@/components/sections/DashboardView/TeamMetaArchiveModal.vue'
import TeamMetaDeleteModal from '@/components/sections/DashboardView/TeamMetaDeleteModal.vue'
import TeamMetaUpdateModal from '@/components/sections/DashboardView/TeamMetaUpdateModal.vue'
import TeamMetaVisibilityModal from '@/components/sections/DashboardView/TeamMetaVisibilityModal.vue'
import type { TeamTreasuryDisplay } from '@/utils/teams/treasury'
import { useGetUserQuery } from '@/queries/user.queries'
import { useTeamListTreasuryBalances } from '@/composables/useTeamListTreasuryBalances'
import { useToast } from '@nuxt/ui/composables'
import { useUserSession } from '@/composables/useUserSession'

const openModal = ref(false)
const showHidden = ref(false)
const showArchived = ref(false)

const route = useRoute()
const userSession = useUserSession()
const { data: currentUser } = useGetUserQuery({
  pathParams: { address: () => userSession.address || undefined }
})

const {
  data: teams,
  isPending: teamsAreFetching,
  error: teamsError
} = useGetTeamsQuery({
  queryParams: {
    userAddress: userSession.address,
    showHidden,
    showArchived
  }
})

const toast = useToast()
const { mutate: updateTeam } = useUpdateTeamMutation()

const toggleFavorite = (team: Team) => {
  updateTeam(
    { pathParams: { id: String(team.id) }, body: { isFavorite: !team.isFavorite } },
    {
      onError: () => {
        toast.add({ title: `Could not update the pin on ${team.name}`, color: 'error' })
      }
    }
  )
}

const { treasuryByTeamId } = useTeamListTreasuryBalances(teams)
const unavailableTreasury: TeamTreasuryDisplay = {
  state: 'unavailable',
  formattedTotal: EMPTY_VALUE,
  accountShares: []
}
const treasuryFor = (team: Team) => treasuryByTeamId.value[team.id] ?? unavailableTreasury

const hasVisibleTeams = computed(
  () =>
    !teamsAreFetching.value &&
    !teamsError.value &&
    Array.isArray(teams.value) &&
    teams.value.length > 0
)

const router = useRouter()

// Opened from the navbar team picker's "Create company" action (/teams?create=1):
// auto-open the create modal, then strip the query so a refresh won't re-open it.
watch(
  () => route.query?.create,
  (create) => {
    if (create) {
      openModal.value = true
      return router.replace({ query: {} })
    }
  },
  { immediate: true }
)

// --- Card actions ---------------------------------------------------------
// The cards only announce what was chosen; the list owns the modals so they
// sit outside the card and their clicks never reach its navigation handler.
type TeamAction = 'update' | 'archive' | 'hide' | 'delete'

const actionTeam = ref<Team | null>(null)
const activeAction = ref<TeamAction | null>(null)

const openAction = (team: Team, action: TeamAction) => {
  actionTeam.value = team
  activeAction.value = action
}

// One shared `activeAction` rather than a flag per modal, so opening one action
// cannot leave another still open behind it.
const actionIsOpen = (action: TeamAction) =>
  computed({
    get: () => activeAction.value === action,
    set: (isOpen: boolean) => {
      activeAction.value = isOpen ? action : null
    }
  })

const updateIsOpen = actionIsOpen('update')
const archiveIsOpen = actionIsOpen('archive')
const visibilityIsOpen = actionIsOpen('hide')
const deleteIsOpen = actionIsOpen('delete')
</script>
