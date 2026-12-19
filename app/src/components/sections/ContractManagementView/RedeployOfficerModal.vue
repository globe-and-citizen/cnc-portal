<template>
  <UModal
    v-model:open="isOpen"
    title="Redeploy Officer Contract"
    description="Deploy a new Officer contract for this team. The previous Officer is archived, not deleted."
  >
    <template #body>
      <UAlert
        color="warning"
        variant="soft"
        icon="i-heroicons-exclamation-triangle"
        title="Read this before continuing"
        class="my-6"
      />

      <div class="mb-6 space-y-4 text-sm">
        <UAlert color="warning" variant="soft" title="What happens">
          <template #description>
            <ul class="list-inside list-disc space-y-1">
              <li>
                A brand-new Officer contract is deployed on-chain, along with fresh sub-contracts
                (Bank, Voting, Board of Directors, Expense Account, Cash Remuneration, Investor /
                Share token).
              </li>
              <li>
                The previous Officer and its sub-contracts are <strong>archived</strong>: their
                database rows stay in place, linked to the old Officer, and remain visible in the
                team's contract history.
              </li>
              <li>
                Your <strong>Safe contract is preserved</strong> — it is not affected by this
                operation.
              </li>
            </ul>
          </template>
        </UAlert>

        <UAlert color="error" variant="soft" title="What you will lose access to">
          <template #description>
            <ul class="list-inside list-disc space-y-1">
              <li>
                Funds held in the <strong>old</strong> Bank, Expense Account and Cash Remuneration
                contracts are still on-chain but are no longer reachable through the new Officer's
                UI. Withdraw or migrate them first if you need them.
              </li>
              <li>
                Existing share tokens issued by the old Investor contract remain valid on-chain but
                the new Investor contract starts from zero. Token holders self-claim their balance
                on the new contract once the migration root is set.
              </li>
              <li>
                Voting and Board of Directors history attached to the old Officer remains visible in
                the archive but is not carried over.
              </li>
            </ul>
          </template>
        </UAlert>
      </div>

      <UAlert
        v-if="shareholderCount > 0"
        color="info"
        variant="soft"
        icon="i-heroicons-information-circle"
        :title="`${shareholderCount} shareholder${shareholderCount === 1 ? '' : 's'} will be migrated automatically`"
        class="mb-6"
      >
        <template #description>
          After the new Officer is deployed, a Merkle root committing the current share token
          holders' balances is set on the new Investor contract. This is a separate transaction
          you'll need to sign right after the deploy — holders then self-claim their balance from
          the Share Token page.
        </template>
      </UAlert>

      <UForm
        :schema="redeploySchema"
        :state="form"
        class="mb-6 flex flex-col gap-4"
        @submit="onRedeploy"
      >
        <UFormField
          label="New share token name"
          name="name"
          required
          help="Full name of the new share token (e.g. Company SHER)"
        >
          <UInput
            v-model="form.name"
            placeholder="Company SHER"
            class="w-full"
            data-test="redeploy-share-name-input"
          />
        </UFormField>
        <UFormField
          label="New symbol"
          name="symbol"
          required
          help="Short ticker symbol (e.g. SHR, COMP)"
        >
          <UInput
            v-model="form.symbol"
            placeholder="SHR"
            class="w-full"
            data-test="redeploy-share-symbol-input"
          />
        </UFormField>

        <UAlert
          v-if="deployError"
          color="error"
          variant="soft"
          icon="i-heroicons-x-circle"
          title="Officer deploy failed"
          :description="formatDeployError(deployError)"
          class="mb-4"
          data-test="deploy-error-alert"
        />

        <UAlert
          v-if="registerError"
          color="error"
          variant="soft"
          icon="i-heroicons-x-circle"
          title="Failed to register the new Officer with the backend"
          :description="registerError.message"
          class="mb-4"
          data-test="register-error-alert"
        />

        <UAlert
          v-if="workflowError"
          color="error"
          variant="soft"
          icon="i-heroicons-x-circle"
          title="Officer redeployed, but a follow-up step failed"
          :description="workflowError.message"
          class="mb-4"
          data-test="workflow-error-alert"
        />

        <UAlert
          v-if="migrationFailed"
          color="error"
          variant="soft"
          icon="i-heroicons-x-circle"
          title="Shareholder migration failed"
          class="mb-4"
          data-test="migration-error-alert"
        >
          <template #description>
            <p>
              The new Officer is deployed and registered, but the shareholder mint did not complete.
              You can retry below, or skip and finish the migration later from the Share Token page.
            </p>
            <p v-if="migrationError" class="mt-2 font-mono text-xs opacity-70">
              {{ migrationError.message }}
            </p>
          </template>
        </UAlert>

        <div class="flex justify-between gap-3">
          <UButton
            color="secondary"
            type="button"
            :disabled="isRunning"
            data-test="cancel-redeploy-contracts"
            @click="onCancelOrSkip"
          >
            {{ migrationFailed ? 'Skip & close' : 'Cancel' }}
          </UButton>
          <TeamArchivedTooltip v-slot="{ disabled: archivedDisabled }">
            <UButton
              v-if="migrationFailed"
              color="primary"
              type="button"
              :loading="isRunning"
              :disabled="isRunning || archivedDisabled"
              data-test="retry-migration"
              @click="retryMigration()"
            >
              Retry shareholder migration
            </UButton>
            <UButton
              v-else
              color="primary"
              type="submit"
              :loading="isRunning"
              :disabled="!canRedeploy || isRunning || archivedDisabled"
              data-test="confirm-redeploy-contracts"
            >
              Redeploy Officer
            </UButton>
          </TeamArchivedTooltip>
        </div>
      </UForm>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  useInvestorName,
  useInvestorShareholders,
  useInvestorSymbol
} from '@/composables/investor/reads'
import type { Address } from 'viem'
import TeamArchivedTooltip from '@/components/ui/TeamArchivedTooltip.vue'
import { formatDeployError } from '@/composables/contracts/useOfficerDeployment'
import { useOfficerRedeploy } from '@/composables/contracts/useOfficerRedeploy'
import { z } from 'zod'

const isOpen = defineModel<boolean>('open', { default: false })

interface Shareholder {
  shareholder: Address
  amount: bigint
}

const form = ref({ name: '', symbol: '' })

const redeploySchema = z.object({
  name: z.string().refine((value) => value.trim().length > 0, {
    message: 'Share token name is required'
  }),
  symbol: z.string().refine((value) => value.trim().length > 0, {
    message: 'Share token symbol is required'
  })
})

const { data: currentInvestorName } = useInvestorName()
const { data: currentInvestorSymbol } = useInvestorSymbol()
const { data: currentShareholders } = useInvestorShareholders()

const { redeploy, retryMigration, skipMigration, reset, isRunning, failure, migrationRecovery } =
  useOfficerRedeploy()

const deployError = computed(() => (failure.value?.stage === 'deploy' ? failure.value.error : null))
const registerError = computed(() =>
  failure.value?.stage === 'registration' ? failure.value.error : null
)
const workflowError = computed(() =>
  failure.value?.stage === 'workflow' ? failure.value.error : null
)
const migrationFailed = computed(() => migrationRecovery.value !== null)
const migrationError = computed(() => migrationRecovery.value?.error ?? null)

const canRedeploy = computed(() => redeploySchema.safeParse(form.value).success)

const shareholderCount = computed(() => {
  const list = currentShareholders.value as readonly Shareholder[] | undefined
  return list?.length ?? 0
})

// Prefill the form with the current on-chain values whenever the modal opens
// or the underlying reads resolve. Users can still override before redeploying.
const prefillFromChain = () => {
  if (typeof currentInvestorName.value === 'string') {
    form.value.name = currentInvestorName.value
  }
  if (typeof currentInvestorSymbol.value === 'string') {
    form.value.symbol = currentInvestorSymbol.value
  }
}

watch([currentInvestorName, currentInvestorSymbol], prefillFromChain)
watch(isOpen, (open) => {
  if (open) prefillFromChain()
  else reset()
})

const onRedeploy = async () => {
  await redeploy({ ...form.value })
  // Close only if the full flow (including any shareholder migration)
  // completed cleanly. If migration is pending-retry, stay open so the user
  // sees the retry button.
  // Keep the modal open whenever any error ref is populated so the user can
  // read the UAlert; the watch on isOpen fires reset() on close, which would
  // wipe the error refs before they're ever shown.
  if (!migrationRecovery.value && !failure.value) {
    isOpen.value = false
  }
}

const onCancelOrSkip = async () => {
  if (migrationFailed.value) {
    await skipMigration()
  }
  isOpen.value = false
}
</script>
