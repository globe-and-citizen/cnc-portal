import { flushPromises, mount } from '@vue/test-utils'
import { FlexRender, getCoreRowModel, getFilteredRowModel, getSortedRowModel, useVueTable } from '@tanstack/vue-table'
import type { ColumnDef, PaginationState, RowSelectionState } from '@tanstack/vue-table'
import { Suspense, defineComponent, h, nextTick, ref, resolveComponent, useTemplateRef } from 'vue'
import type { PropType } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import Customers from '~/pages/customers.vue'
import type { User } from '~/types'
import { formStubs, stubVueAutoImports } from './dashboardFormStubs'

const customers: User[] = [
  { id: 15, name: 'Alice', email: 'alice@example.invalid', status: 'subscribed', location: 'Lomé' },
  { id: 29, name: 'Ben', email: 'ben@example.invalid', status: 'bounced', location: 'Accra' }
]

// Render the page's actual cell definitions and filters with the same TanStack table API.
const CustomerTable = defineComponent({
  props: {
    data: { type: Array as PropType<User[]>, required: true },
    columns: { type: Array as PropType<ColumnDef<User>[]>, required: true },
    pagination: { type: Object as PropType<PaginationState>, required: true },
    rowSelection: { type: Object as PropType<RowSelectionState>, required: true }
  },
  emits: ['update:pagination', 'update:rowSelection', 'update:columnFilters', 'update:columnVisibility'],
  setup(props, { emit, expose }) {
    const table = useVueTable({
      get data() { return props.data },
      get columns() { return props.columns },
      state: {
        get pagination() { return props.pagination },
        get rowSelection() { return props.rowSelection }
      },
      onRowSelectionChange: next => emit('update:rowSelection', typeof next === 'function' ? next(props.rowSelection) : next),
      onColumnVisibilityChange: (next) => {
        const state = typeof next === 'function' ? next(table.getState().columnVisibility) : next
        table.setState(current => ({ ...current, columnVisibility: state }))
        emit('update:columnVisibility', state)
      },
      onColumnFiltersChange: (next) => {
        const state = typeof next === 'function' ? next(table.getState().columnFilters) : next
        table.setState(current => ({ ...current, columnFilters: state }))
        emit('update:columnFilters', state)
      },
      getCoreRowModel: getCoreRowModel(),
      getFilteredRowModel: getFilteredRowModel(),
      getSortedRowModel: getSortedRowModel()
    })
    expose({ tableApi: table })
    return () => h('table', [
      h('thead', table.getHeaderGroups().map(group => h('tr', group.headers.map(header => h('th', [
        h(FlexRender, { render: header.column.columnDef.header, props: header.getContext() })
      ]))))),
      h('tbody', table.getRowModel().rows.map(row => h('tr', row.getVisibleCells().map(cell => h('td', [
        h(FlexRender, { render: cell.column.columnDef.cell, props: cell.getContext() })
      ])))))
    ])
  }
})

const menu = { props: ['items'], template: '<div><slot /><button v-for="item in items" @click="item.onSelect?.($event)">{{item.label}}</button></div>' }
afterEach(() => vi.unstubAllGlobals())

it('filters and sorts customers, selects rows, runs row actions, and synchronizes pagination', async () => {
  stubVueAutoImports()
  vi.stubGlobal('resolveComponent', resolveComponent)
  vi.stubGlobal('useTemplateRef', useTemplateRef)
  vi.stubGlobal('h', h)
  const page = ref(1)
  const size = ref(10)
  let count: () => number = () => 0
  vi.stubGlobal('usePagination', (total: () => number) => {
    count = total
    expect(total()).toBe(0)
    return { page, pageSize: size }
  })
  const toast = { add: vi.fn() }
  vi.stubGlobal('useToast', () => toast)
  const writeText = vi.fn()
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
  vi.stubGlobal('useFetch', () => ({ data: ref(customers), status: ref('success') }))

  const paginator = { props: ['page', 'pageSize', 'total'], emits: ['update:page', 'update:pageSize'], template: '<section />' }
  const checkbox = { props: ['modelValue', 'ariaLabel'], emits: ['update:modelValue'], template: '<input type="checkbox" :aria-label="ariaLabel" :checked="modelValue === true" @change="$emit(\'update:modelValue\', $event.target.checked)">' }
  const wrapper = mount(defineComponent({ render: () => h(Suspense, null, { default: () => h(Customers) }) }), {
    global: { stubs: { ...formStubs, UTable: CustomerTable, UDropdownMenu: menu, UCheckbox: checkbox,
      UButton: { ...formStubs.UButton, template: '<button :data-icon="icon">{{label}}<slot /><slot name="trailing" /></button>' },
      UDashboardPanel: { template: '<div><slot name="header" /><slot name="body" /></div>' },
      CustomersAddModal: true, CustomersDeleteModal: { template: '<div><slot /></div>' }, UDashboardSidebarCollapse: true,
      UBadge: { template: '<span><slot /></span>' }, UKbd: { template: '<kbd><slot /></kbd>' }, AccountingPagination: paginator } }
  })
  await flushPromises()
  const body = () => wrapper.findAll('tbody tr')
  expect(body()).toHaveLength(2)
  expect(body()[0]!.text()).toContain('Alice')
  expect(body()[0]!.text()).toContain('Lomé')
  expect(count()).toBe(2)
  expect(wrapper.get('kbd').text()).toBe('1')
  const visibility = wrapper.findAllComponents(menu).find(dropdown => dropdown.props('items')?.some((item: { type: string }) => item.type === 'checkbox'))!
  const location = visibility.props('items').find((item: { label: string }) => item.label === 'Location')
  const event = new Event('click', { cancelable: true })
  location.onSelect(event)
  expect(event.defaultPrevented).toBe(true)
  location.onUpdateChecked(false)
  await nextTick()
  expect(body()[0]!.text()).not.toContain('Lomé')
  location.onUpdateChecked(true)
  await nextTick()
  expect(body()[0]!.text()).toContain('Lomé')
  const header = wrapper.get('thead button')
  await header.trigger('click')
  await header.trigger('click')
  expect(body()[0]!.text()).toContain('Ben')
  await header.trigger('click')
  expect(body()[0]!.text()).toContain('Alice')
  const filter = wrapper.getComponent(formStubs.USelect)
  filter.vm.$emit('update:modelValue', 'bounced')
  await nextTick()
  expect(body()).toHaveLength(1)
  expect(body()[0]!.text()).toContain('Ben')
  filter.vm.$emit('update:modelValue', 'all')
  await nextTick()
  await wrapper.get('input[placeholder="Filter emails..."]').setValue('alice')
  expect(body()).toHaveLength(1)
  const row = body()[0]!
  await row.findAll('button').find(button => button.text() === 'Copy customer ID')!.trigger('click')
  expect(writeText).toHaveBeenCalledWith('15')
  await row.findAll('button').find(button => button.text() === 'Delete customer')!.trigger('click')
  expect(toast.add).toHaveBeenCalledWith(expect.objectContaining({ title: 'Customer deleted' }))
  await row.get('input[aria-label="Select row"]').setValue(true)
  expect(wrapper.text()).toContain('1 of 1 row(s) selected')
  await wrapper.get('input[aria-label="Select all"]').setValue(false)
  expect(wrapper.text()).toContain('0 of 1 row(s) selected')
  const table = wrapper.getComponent(CustomerTable)
  table.vm.$emit('update:pagination', { pageIndex: 2, pageSize: 25 })
  await nextTick()
  expect(page.value).toBe(3)
  expect(size.value).toBe(25)
  table.vm.$emit('update:pagination', { pageIndex: 2, pageSize: 25 })
  await nextTick()
  expect(table.props('pagination')).toEqual({ pageIndex: 2, pageSize: 25 })
  const footer = wrapper.getComponent(paginator)
  footer.vm.$emit('update:page', 2)
  footer.vm.$emit('update:pageSize', 5)
  await nextTick()
  expect(table.props('pagination')).toEqual({ pageIndex: 1, pageSize: 5 })
  wrapper.unmount()
})
