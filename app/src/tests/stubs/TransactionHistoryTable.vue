<template>
  <table :aria-busy="loading">
    <thead>
      <tr>
        <th v-for="column in columns" :key="column.accessorKey">{{ column.header }}</th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="row in table.getRowModel().rows"
        :key="row.id"
        :data-depth="row.depth"
        :data-tx="row.original.txHash"
        :class="meta?.class?.tr(row)"
      >
        <td v-for="cell in row.getVisibleCells()" :key="cell.id" :data-column="cell.column.id">
          <slot :name="`${cell.column.id}-cell`" :row="row" />
        </td>
      </tr>
      <tr v-if="!data.length">
        <td :colspan="columns.length"><slot name="empty" /></td>
      </tr>
    </tbody>
  </table>
</template>

<script setup lang="ts">
import {
  type ExpandedState,
  type Row,
  getCoreRowModel,
  getExpandedRowModel,
  useVueTable
} from '@tanstack/vue-table'
import { computed } from 'vue'

defineOptions({ name: 'UTable', inheritAttrs: false })
type Transaction = { txHash: string }
const props = defineProps<{
  data: Transaction[]
  columns: { accessorKey: string; header: string }[]
  getSubRows: (row: Transaction) => Transaction[]
  loading?: boolean
  meta?: { class?: { tr: (row: Row<Transaction>) => string } }
}>()
const expanded = defineModel<ExpandedState>('expanded', { default: () => ({}) })
const table = useVueTable({
  data: computed(() => props.data),
  get columns() {
    return props.columns
  },
  getSubRows: (row) => props.getSubRows(row),
  getCoreRowModel: getCoreRowModel(),
  getExpandedRowModel: getExpandedRowModel(),
  state: {
    get expanded() {
      return expanded.value
    }
  },
  onExpandedChange: (update) => {
    expanded.value = typeof update === 'function' ? update(expanded.value) : update
  }
})
</script>
