<template>
  <MemoField
    v-model="memo"
    help="Shown on this transaction in Accounting to team members. Saved by the portal, not on the blockchain."
  />
</template>

<script setup lang="ts">
import MemoField from '@/components/forms/MemoField.vue'

const memo = defineModel<string>({ required: true })
</script>
