<template>
  <div class="flex flex-col gap-5.5">
    <!-- Cancel -->
    <button
      type="button"
      class="text-muted hover:text-default flex cursor-pointer items-center gap-2 text-sm"
      @click="goList"
    >
      <UIcon name="heroicons:x-mark" class="size-4" />
      Cancel
    </button>

    <div>
      <h1 class="text-2xl font-bold tracking-tight">New credit call</h1>
      <p class="text-muted mt-1.5 text-sm">
        Set the amount, terms and who can lend, then publish it on-chain from the Credit Account.
      </p>
    </div>

    <div class="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
      <!-- Wizard -->
      <div class="border-default bg-default overflow-hidden rounded-2xl border shadow-sm">
        <StepIndicator :steps="stepLabels" :current="step" />

        <div class="px-6 py-6">
          <!-- Step 1 — Basics -->
          <div v-if="step === 0" class="flex flex-col gap-4.5">
            <div>
              <label class="mb-1.5 block text-sm font-medium" for="cc-name">Round name</label>
              <UInput
                id="cc-name"
                v-model="form.name"
                :color="basicsErrors.name ? 'error' : undefined"
                placeholder="e.g. Q3 runway bridge"
                class="w-full"
                data-test="cc-name"
              />
              <p v-if="basicsErrors.name" class="text-error mt-1 text-xs" data-test="cc-name-error">
                {{ basicsErrors.name }}
              </p>
            </div>
            <div>
              <label class="mb-1.5 block text-sm font-medium" for="cc-desc">Purpose</label>
              <UTextarea
                id="cc-desc"
                v-model="form.desc"
                placeholder="What is this credit for? Members see this before lending."
                class="w-full"
              />
            </div>
            <div class="grid grid-cols-2 gap-4">
              <div>
                <label class="mb-1.5 block text-sm font-medium" for="cc-target"
                  >Target amount</label
                >
                <UInput
                  id="cc-target"
                  v-model="form.target"
                  type="number"
                  min="0"
                  :color="basicsErrors.target ? 'error' : undefined"
                  :disabled="isOfferOnChain"
                  placeholder="25000"
                  class="w-full"
                  data-test="cc-target"
                >
                  <template #trailing>
                    <span class="text-muted text-xs font-bold">{{ form.token }}</span>
                  </template>
                </UInput>
                <p
                  v-if="basicsErrors.target"
                  class="text-error mt-1 text-xs"
                  data-test="cc-target-error"
                >
                  {{ basicsErrors.target }}
                </p>
              </div>
              <div>
                <label id="cc-token-label" class="mb-1.5 block text-sm font-medium">Token</label>
                <div class="flex gap-1.5" role="radiogroup" aria-labelledby="cc-token-label">
                  <button
                    v-for="t in tokens"
                    :key="t"
                    type="button"
                    role="radio"
                    :aria-checked="form.token === t"
                    :disabled="isOfferOnChain"
                    :class="creditChipClass(form.token === t)"
                    :data-test="`cc-token-${t}`"
                    @click="form.token = t"
                  >
                    {{ t }}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Step 2 — Terms -->
          <CreditCallTermsStep v-else-if="step === 1" ref="termsStepRef" v-model:form="form" />

          <!-- Step 3 — Access -->
          <CreditCallAccessStep v-else ref="accessStepRef" v-model:form="form" />
        </div>

        <!-- Error -->
        <div v-if="submitError" class="px-6 pb-4">
          <UAlert
            color="error"
            variant="soft"
            icon="i-lucide-circle-alert"
            :description="submitError"
            data-test="cc-error"
          />
        </div>

        <!-- Footer nav -->
        <div class="border-default flex items-center justify-between border-t px-6 py-4">
          <UButton
            variant="ghost"
            color="neutral"
            icon="heroicons:arrow-left"
            label="Back"
            :class="{ invisible: step === 0 }"
            :disabled="isPublishing"
            data-test="cc-back"
            @click="back"
          />
          <UButton
            color="primary"
            :label="publishLabel"
            :trailing-icon="
              isLastStep || isOfferOnChain ? 'heroicons:rocket-launch' : 'heroicons:arrow-right'
            "
            :loading="isPublishing"
            :disabled="isPublishing"
            data-test="cc-next"
            @click="next"
          />
        </div>
      </div>

      <!-- Live summary -->
      <CreditCallSummaryCard :form="form" :whitelist-count="whitelistCount" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { type CreditCallForm, createCreditCallTermsSchema, creditCallBasicsSchema } from '@/types'
import { applyZodFieldErrors, toCreditCallOfferParams } from '@/utils/communityCredit/model'
import {
  buildCreditOfferingForm,
  createDefaultCreditCallForm,
  creditCallDeadlineContext,
  creditChipClass
} from '@/utils/communityCredit/wizard'
import { computed, reactive, ref, watch } from 'vue'
import {
  useFixedReturnAddress,
  useFixedReturnGetSupportedTokens
} from '@/composables/fixedReturn/reads'
import { useRoute, useRouter } from 'vue-router'
import type { Address } from 'viem'
import CreditCallAccessStep from '@/components/sections/CommunityCreditView/CreditCallAccessStep.vue'
import CreditCallSummaryCard from '@/components/sections/CommunityCreditView/CreditCallSummaryCard.vue'
import CreditCallTermsStep from '@/components/sections/CommunityCreditView/CreditCallTermsStep.vue'
import StepIndicator from '@/components/ui/StepIndicator.vue'
import { classifyError } from '@/utils/errors/classifyContractError'
import { fixedReturnAbi } from '@/artifacts/abi/generated'
import { getSupportedCreditTokenOptions } from '@/utils/communityCredit/offer'
import { invalidateAfterCreateLendingOffer } from '@/composables/fixedReturn/invalidation'
import { parseEventLogs } from 'viem'
import { useCreateFixedReturnOfferingMutation } from '@/queries/fixedReturnOffering.queries'
import { useFixedReturnCreateLendingOffer } from '@/composables/fixedReturn/writes'
import { useQueryClient } from '@tanstack/vue-query'
import { useToast } from '@nuxt/ui/composables'

const route = useRoute()
const router = useRouter()
const toast = useToast()
const queryClient = useQueryClient()
const fixedReturnAddress = useFixedReturnAddress()

const teamId = computed(() => String(route.params.id))

const stepLabels = ['Basics', 'Terms', 'Access']
const step = ref(0)
const isLastStep = computed(() => step.value === stepLabels.length - 1)

type StepHandle = { validate?: () => boolean } | null
const termsStepRef = ref<StepHandle>(null)
const accessStepRef = ref<StepHandle>(null)

// Only tokens this team's FixedReturn contract actually accepts (ERC20-only).
const { data: supportedTokens } = useFixedReturnGetSupportedTokens()
const tokens = computed(() =>
  getSupportedCreditTokenOptions((supportedTokens.value as Address[] | undefined) ?? []).map(
    (option) => option.value
  )
)

const form = reactive<CreditCallForm>(createDefaultCreditCallForm())

// Keep the selected token valid against what the contract supports.
watch(
  tokens,
  (list) => {
    const [first] = list
    if (first && !list.includes(form.token)) form.token = first
  },
  { immediate: true }
)

const whitelistCount = computed(() => form.whitelist.length)

const createOfferResult = useFixedReturnCreateLendingOffer()
const createMetadataResult = useCreateFixedReturnOfferingMutation()
const isPublishing = computed(
  () => createOfferResult.isPending.value || createMetadataResult.isPending.value
)
const submitError = ref<string | null>(null)
// Set once createLendingOffer's tx is mined, so a retry after a metadata POST
// failure repairs just that instead of re-sending the on-chain tx. Never cleared
// while on this page: the round's target, token, terms and access are now fixed
// on-chain (FixedReturn has no edit or cancel), so only the off-chain name and
// purpose stay editable — see back()/next().
const createdOfferId = ref<number | null>(null)
const isOfferOnChain = computed(() => createdOfferId.value !== null)
const publishLabel = computed(() => {
  if (isPublishing.value) return 'Publishing…'
  if (isOfferOnChain.value) return 'Retry saving details'
  return isLastStep.value ? 'Publish credit call' : 'Continue'
})

const basicsErrors = reactive<Record<string, string>>({})

/** Validates the Basics step; populates basicsErrors and returns whether it passed. */
function validateBasics(): boolean {
  const result = creditCallBasicsSchema.safeParse({ name: form.name, target: form.target })
  return applyZodFieldErrors(result, basicsErrors)
}

function back() {
  // Once the round is on-chain, Terms/Access can't change — jump straight back to
  // Basics, where only the name and purpose are still editable.
  if (isOfferOnChain.value) step.value = 0
  else if (step.value > 0) step.value--
}

/** Re-checks the Terms step's deadline directly against `form` — CreditCallTermsStep
 *  isn't mounted once the wizard has moved past it, and its own validate() only runs
 *  when leaving that step, never again right before publish, when the deadline can
 *  have gone stale after time spent on Access. */
function isTermsDeadlineStillValid(): boolean {
  const schema = createCreditCallTermsSchema(creditCallDeadlineContext())
  return schema.safeParse({
    rate: form.rate,
    deadline: form.deadline,
    deadlineTime: form.deadlineTime,
    period: form.period
  }).success
}

function next() {
  if (step.value === 0 && !validateBasics()) return
  // Only the off-chain details are left to save: skip Terms/Access and the deadline
  // re-check, which no longer applies to a round that already exists.
  if (isOfferOnChain.value) return publish()
  if (step.value === 1 && termsStepRef.value?.validate?.() === false) return
  if (step.value === 2 && accessStepRef.value?.validate?.() === false) return

  if (!isLastStep.value) {
    step.value++
    return
  }

  if (!isTermsDeadlineStillValid()) {
    submitError.value =
      'Subscription deadline must be a little further in the future — go back to Terms to update it.'
    return
  }
  return publish()
}

async function publish() {
  submitError.value = null
  if (!fixedReturnAddress.value) {
    submitError.value = 'No Credit Account is deployed for this team.'
    return
  }

  try {
    // A retry after a metadata-only failure skips straight to that instead of
    // sending a second createLendingOffer tx that would orphan the first one.
    let offerId = createdOfferId.value

    if (offerId === null) {
      const params = toCreditCallOfferParams(buildCreditOfferingForm(form), form.whitelist)
      const { receipt } = await createOfferResult.mutateAsync({ args: [params] })

      // Decoded from this tx's own receipt, not a getTotalOfferings() re-read — a
      // concurrent create landing in between would otherwise hand us its offer id.
      const [event] = parseEventLogs({
        abi: fixedReturnAbi,
        eventName: 'LendingOfferCreated',
        logs: receipt.logs
      })
      if (!event) throw new Error('LendingOfferCreated event not found in transaction receipt')
      offerId = Number(event.args.offerId)
      createdOfferId.value = offerId
    }

    if (form.name.trim()) {
      await createMetadataResult.mutateAsync({
        body: {
          teamId: Number(teamId.value),
          offerId,
          title: form.name.trim(),
          purpose: form.desc.trim() || undefined
        }
      })
    }

    await invalidateAfterCreateLendingOffer(queryClient)
    toast.add({ title: 'Credit call published — now Open', color: 'success' })
  } catch (error) {
    const message = classifyError(error, { contract: 'FixedReturn' }).userMessage
    submitError.value =
      createdOfferId.value !== null
        ? `Round #${createdOfferId.value} was created on-chain, but saving its title and purpose failed (${message}). Click "Retry saving details" to try again — this will not create another on-chain round.`
        : message
    return
  }
  return goList()
}

function goList() {
  return router.push({ name: 'community-credit', params: { id: teamId.value } })
}
</script>
