<template>
  <UCard class="w-full" data-test="daily-breakdown">
    <div>
      <h2 class="pb-4">Weekly Claims: {{ selectedWeek.formatted }}</h2>
      <div
        v-for="(entry, index) in weekDayClaims"
        :key="index"
        :class="[
          'mb-2 flex items-center justify-between rounded-lg border px-4 py-3 transition-colors',
          entry.totalMinutes > 0
            ? 'border border-emerald-500 bg-green-50 text-emerald-700'
            : 'bg-gray-100 text-gray-400',
          canQuickSubmitDay(entry)
            ? 'cursor-pointer hover:border-emerald-300 hover:bg-emerald-50/60'
            : 'cursor-default'
        ]"
        :role="canQuickSubmitDay(entry) ? 'button' : undefined"
        :tabindex="canQuickSubmitDay(entry) ? 0 : undefined"
        @click="onDayRowClick(entry)"
        @keydown.enter.self.prevent="onDayRowClick(entry)"
        @keydown.space.self.prevent="onDayRowClick(entry)"
      >
        <div class="flex min-w-30 items-center gap-2">
          <span
            class="h-3 w-3 rounded-full"
            :class="entry.totalMinutes > 0 ? 'bg-emerald-700' : 'bg-gray-300'"
          />
          <span class="font-medium">{{ formatDateWeekdayShort(entry.date) }}</span>

          <!-- Attachment icon if files exist -->
          <span
            v-if="entry.totalMinutes > 0 && hasAttachments(entry.claims)"
            class="inline-flex items-center"
            data-test="attachment-icon"
            title="Has attachments"
          >
            <Icon icon="heroicons:paper-clip" class="h-4 w-4 text-blue-600" />
          </span>
        </div>

        <div v-if="entry.totalMinutes > 0" class="w-3/5 space-y-3 pl-10 text-sm text-gray-500">
          <div v-for="claim in entry.claims" :key="claim.id" class="space-y-2">
            <!-- Memo above -->
            <div class="flex items-center justify-between gap-3">
              <ClaimMemoContent :memo="claim.memo" class="min-w-0 flex-1" />
              <ClaimActions
                v-if="canModifyClaims"
                :claim="claim"
                :week-claims="props.weeklyClaim?.claims ?? []"
                :weekly-goals="props.weeklyClaim?.weeklyGoals"
              />
            </div>
            <!-- File gallery below memo -->
            <ExpandableFileGallery
              v-if="claim.fileAttachments && claim.fileAttachments.length > 0"
              :previews="buildFilePreviews(claim.fileAttachments)"
              :max-visible="4"
              item-size-class="w-10 h-10"
              expanded-item-size-class="w-16 h-16"
              data-test="claim-files-expandable"
            />
          </div>
        </div>

        <div class="flex min-w-22.5 items-center justify-end gap-2 text-base">
          <UButton
            v-if="canQuickSubmitDay(entry)"
            variant="soft"
            color="neutral"
            size="xs"
            class="h-7 w-7 justify-center rounded-md p-0 text-lg leading-none"
            data-test="quick-submit-day-button"
            @click.stop="onQuickSubmitClick(entry)"
          >
            +
          </UButton>
          <IconifyIcon icon="heroicons:clock" class="h-4 w-4 text-gray-500" />
          {{ formatMinutesAsDuration(entry.totalMinutes) }}
        </div>
      </div>
    </div>
  </UCard>
</template>

<script setup lang="ts">
import type { Claim, WeeklyClaim } from '@/types'
import type { Address } from 'viem'
import ClaimActions from '@/components/sections/ClaimHistoryView/ClaimActions.vue'
import ClaimMemoContent from '@/components/sections/ClaimHistoryView/ClaimMemoContent.vue'
import ExpandableFileGallery from '@/components/sections/CashRemunerationView/Form/ExpandableFileGallery.vue'
import { Icon } from '@iconify/vue'
import { Icon as IconifyIcon } from '@iconify/vue'
import type { Week } from '@/utils/dates/calendar'
import { computed } from 'vue'
import dayjs from 'dayjs'
import { formatDateWeekdayShort } from '@/utils/format'
import { formatMinutesAsDuration } from '@/utils/wages/model'
import isoWeek from 'dayjs/plugin/isoWeek'
import { useUserSession } from '@/composables/useUserSession'
import utc from 'dayjs/plugin/utc'

dayjs.extend(utc)
dayjs.extend(isoWeek)

interface Props {
  weeklyClaim?: WeeklyClaim
  selectedWeek: Week
  memberAddress: Address
  /**
   * When true, quick-submit is only offered for days the backend would accept
   * (current ISO week, up to SUBMIT_RESTRICTION_MAX_DAYS_BACK days in the past).
   * Mirrors the claim calendar guard and the server-side enforcement
   * in addClaim, so old/out-of-window days don't expose a "+" that 400s.
   */
  isRestricted?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  weeklyClaim: undefined,
  isRestricted: false
})
const emit = defineEmits<{
  'quick-submit': [dayIso: string]
}>()

const userSession = useUserSession()

interface FileAttachment {
  fileType: string
  fileSize: number
  fileKey: string
  fileUrl: string
}

const buildFilePreviews = (files: FileAttachment[]) => {
  const imageMimeTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp']

  return files.map((file) => {
    // Use MIME type to determine if it's an image
    const isImage = imageMimeTypes.includes(file?.fileType)
    // Derive display name from fileKey (basename)
    const displayName = file.fileKey?.split('/').pop() || 'file'

    return {
      previewUrl: file.fileUrl,
      fileName: displayName, // Display name derived from key
      fileSize: file.fileSize,
      fileType: file.fileType,
      isImage,
      key: file.fileKey
    }
  })
}

const hasAttachments = (claims: Claim[]): boolean => {
  return claims.some((claim) => claim.fileAttachments && claim.fileAttachments.length > 0)
}

const weekDayClaims = computed(() => {
  const weekStart = dayjs(props.selectedWeek.isoString).utc().startOf('isoWeek')
  return [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const date = weekStart.add(i, 'day')
    const dailyClaims =
      props.weeklyClaim?.claims?.filter((claim) => claim.dayWorked === date.toISOString()) || []
    return {
      date,
      claims: dailyClaims,
      totalMinutes: dailyClaims.reduce((sum: number, claim) => sum + claim.minutesWorked, 0)
    }
  })
})

const canModifyClaims = computed(() => {
  if (!props.weeklyClaim) return false
  return (
    props.weeklyClaim.status === 'pending' &&
    props.weeklyClaim.wage.userAddress === userSession.address
  )
})

type DayEntry = {
  date: dayjs.Dayjs
  claims: Claim[]
  totalMinutes: number
}

const SUBMIT_RESTRICTION_MAX_DAYS_BACK = 4

const isDayWithinSubmitWindow = (date: dayjs.Dayjs): boolean => {
  const d = date.utc().startOf('day')
  const today = dayjs.utc().startOf('day')
  const currentWeekStart = today.startOf('isoWeek')
  const currentWeekEnd = today.endOf('isoWeek')
  if (d.isBefore(currentWeekStart, 'day') || d.isAfter(currentWeekEnd, 'day')) return false
  const daysDiff = today.diff(d, 'day')
  return daysDiff >= 0 && daysDiff <= SUBMIT_RESTRICTION_MAX_DAYS_BACK
}

const canQuickSubmitDay = (entry: DayEntry): boolean => {
  if (entry.totalMinutes !== 0 || props.memberAddress !== userSession.address) return false
  if (props.isRestricted && !isDayWithinSubmitWindow(entry.date)) return false
  return true
}

const onQuickSubmitClick = (entry: DayEntry) => {
  if (!canQuickSubmitDay(entry)) return
  emit('quick-submit', entry.date.toISOString())
}

const onDayRowClick = (entry: DayEntry) => {
  onQuickSubmitClick(entry)
}
</script>
