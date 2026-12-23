<template>
  <div>
    <p
      ref="memoText"
      class="font-medium wrap-anywhere whitespace-pre-line text-gray-700"
      :class="{ 'line-clamp-3': !isExpanded }"
      data-test="claim-memo"
    >
      {{ memo }}
    </p>
    <UButton
      v-if="isTruncated"
      variant="link"
      size="sm"
      class="px-0"
      :aria-expanded="isExpanded"
      :label="isExpanded ? 'Show less' : 'Read more'"
      data-test="claim-memo-toggle"
      @click="isExpanded = !isExpanded"
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, useTemplateRef, watch } from 'vue'
import { useResizeObserver } from '@vueuse/core'

const props = defineProps<{ memo: string }>()

const memoText = useTemplateRef<HTMLParagraphElement>('memoText')
const isExpanded = ref(false)
const isTruncated = ref(false)

/** Only the collapsed text can tell whether three lines hide part of the memo. */
function measureTruncation(): void {
  if (!memoText.value || isExpanded.value) return
  isTruncated.value = memoText.value.scrollHeight > memoText.value.clientHeight
}

/** A new text starts folded, so that it can be measured. */
function foldNewMemo(): void {
  isExpanded.value = false
}

onMounted(measureTruncation)
useResizeObserver(memoText, measureTruncation)
watch(() => props.memo, foldNewMemo)
watch([() => props.memo, isExpanded], measureTruncation, { flush: 'post' })
</script>
