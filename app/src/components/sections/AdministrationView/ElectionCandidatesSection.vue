<template>
  <UCard>
    <template #header>Candidates</template>
    <div class="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
      <ElectionCandidateCard
        v-for="candidate in candidates"
        :key="candidate.address"
        :candidate="candidate"
        :is-loading="isLoadingCastVote"
        @cast-vote="castVote"
      />
    </div>
  </UCard>
</template>

<script lang="ts" setup>
import { computed, watch } from 'vue'
import { includesAddress, isSameAddress } from '@/utils/elections/election'
import {
  useBoDElections,
  useElectionsCastVote,
  useElectionsGetCandidateVoteCounts,
  useElectionsGetVoterChoice,
  useElectionsHasVoted
} from '@/composables/elections'
import type { Address } from 'viem'
import ElectionCandidateCard from './ElectionCandidateCard.vue'
import type { User } from '@/types'
import { classifyError } from '@/utils/errors/classifyContractError'
import { log } from '@/lib/logging'
import { useTeamStore } from '@/stores'
import { useTeamWriteGuard } from '@/composables/useTeamWriteGuard'
import { useUserSession } from '@/composables/useUserSession'

const props = defineProps<{ electionId: bigint }>()
const teamStore = useTeamStore()
const toast = useToast()
const electionId = computed(() => props.electionId)

const userSession = useUserSession()
const { candidateList, voteCount, electionStatus, winners } = useBoDElections(electionId)
const voter = computed(() => userSession.address as Address | undefined)
const { data: candidateVoteCounts, error: errorCandidateVoteCounts } =
  useElectionsGetCandidateVoteCounts(electionId, candidateList)
const { data: hasVoted, error: errorHasVoted } = useElectionsHasVoted(electionId, voter)
const { data: voterChoice } = useElectionsGetVoterChoice(electionId, voter)
const { mutate: executeCastVote, isPending: isLoadingCastVote } = useElectionsCastVote()
const { isWriteDisabled, archivedTooltip } = useTeamWriteGuard()

const totalVotes = computed(() => Number(voteCount.value ?? 0))
const isVoteDisabled = computed(
  () =>
    isWriteDisabled.value ||
    hasVoted.value === true ||
    electionStatus.value?.text === 'Upcoming' ||
    electionStatus.value?.text === 'Completed'
)
const voteTooltip = computed(() => archivedTooltip.value)

const membersByAddress = computed(
  () =>
    new Map(
      (teamStore.currentTeam?.members ?? []).map((member) => [
        member.address.toLowerCase(),
        member as User & { role?: string }
      ])
    )
)

const candidates = computed(() =>
  (candidateList.value ?? []).map((address) => {
    const member = membersByAddress.value.get(address.toLowerCase())

    return {
      address,
      name: member?.name || 'Unknown',
      role: member?.role || 'Candidate',
      imageUrl: member?.imageUrl,
      currentVotes: Number(candidateVoteCounts.value?.[address] ?? 0n),
      totalVotes: totalVotes.value,
      isSelected: hasVoted.value === true && isSameAddress(voterChoice.value, address),
      isElectionWinner: includesAddress(winners.value, address),
      isVoteDisabled: isVoteDisabled.value,
      voteTooltip: voteTooltip.value
    }
  })
)

watch(errorCandidateVoteCounts, (error) => {
  if (error) log.error('Error fetching candidate vote counts:', error)
})

watch(errorHasVoted, (error) => {
  if (error) log.error('Error checking vote status:', error)
})

/**
 * No pre-flight here: the write layer already simulates through the ABI before
 * sending, so a refusal the contract has a name for — closed ballot, voter not
 * registered, already voted — reaches the user once, from one place. It also
 * refreshes the ballot as one bounded set: the total, grouped candidate counts
 * and this voter's choice settle without re-fetching the immutable election
 * record that owns the page.
 */
const castVote = (candidateAddress: Address) => {
  executeCastVote(
    { args: [electionId.value, candidateAddress] },
    {
      onSuccess: () => {
        toast.add({ title: 'Vote Casted successfully!', color: 'success' })
      },
      onError: (error) => {
        log.error('Error casting vote:', error)
        const classified = classifyError(error, { contract: 'Elections' })
        if (classified.category === 'user_rejected') return
        toast.add({ title: classified.userMessage, color: 'error' })
      }
    }
  )
}
</script>
