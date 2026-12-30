<template>
  <div
    v-if="trend"
    class="flex flex-row gap-1 text-black"
    data-test="trend"
    :data-direction="trend.direction"
  >
    <img
      :src="uptrendIcon"
      alt=""
      aria-hidden="true"
      :class="{ 'rotate-180': trend.direction === 'down' }"
    />
    <div>
      <span class="text-sm font-semibold" data-test="percentage-change">
        {{ trend.direction === 'up' ? '+' : '-' }} {{ trend.percent }}%
      </span>
      <span class="text-xs font-medium text-[#637381]">than {{ period }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { formatNumber } from '@/utils/format'
import uptrendIcon from '@/assets/uptrend.svg'

const props = defineProps<{
  /** Percentage change to show; nothing is shown when it is unknown. */
  change: number | null
  /** What the change is measured against, e.g. `last week`. */
  period: string
}>()

const trend = computed(() => {
  if (props.change === null) return null
  return {
    percent: formatNumber(Math.abs(props.change), { minDecimals: 1, maxDecimals: 1 }),
    direction: props.change >= 0 ? 'up' : 'down'
  }
})
</script>
