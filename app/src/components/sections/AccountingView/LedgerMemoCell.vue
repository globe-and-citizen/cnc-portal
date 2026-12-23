<template>
  <!-- `w-0 min-w-full` stops a long memo from widening the Activity column. -->
  <UPopover :content="{ align: 'start' }">
    <button
      type="button"
      class="bg-muted hover:bg-elevated focus-visible:ring-primary flex w-0 min-w-full cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-left text-sm focus-visible:ring-2 focus-visible:outline-none"
      data-test="ledger-memo"
    >
      <UIcon name="i-lucide-message-square-text" class="text-muted size-4 shrink-0" />
      <span class="sr-only">Memo:</span>
      <span class="truncate" data-test="ledger-memo-text">{{ memo }}</span>
    </button>

    <template #content>
      <p
        class="max-h-80 w-80 overflow-y-auto p-4 text-sm break-words whitespace-pre-line"
        data-test="ledger-memo-full"
      >
        {{ memo }}
      </p>
    </template>
  </UPopover>
</template>

<script setup lang="ts">
defineProps<{ memo: string }>()
</script>
