import { describe, expect, it } from 'vitest'
import type { FormattedBodActions } from '@/utils/contracts/bodActions'
import PendingBodActionsTable from '../PendingBodActionsTable.vue'
import { mockBODReads } from '@/tests/mocks'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

const requester = '0x1111111111111111111111111111111111111111'
const action: FormattedBodActions[number] = {
  id: 1,
  actionId: 5,
  targetAddress: '0x2222222222222222222222222222222222222222',
  description: 'Pay wages',
  userAddress: requester,
  isExecuted: false,
  data: '0x',
  teamId: 1,
  requestedBy: { name: 'Ada', address: requester },
  dateCreated: 'Jul 2',
  title: 'Transfer'
}
const table = {
  props: ['data', 'columns'],
  template:
    '<div><div v-for="item in data" :key="item.id"><slot v-for="column in columns" :key="column.accessorKey" :name="column.accessorKey + \'-cell\'" :row="{original:item}"/></div></div>'
}

describe('pending board actions', () => {
  it('offers only confirmed pending actions for review and removes them once executed', async () => {
    const executed = mockBODReads.isActionExecuted.data
    executed.value = undefined
    const wrapper = mount(PendingBodActionsTable, {
      props: { pendingActions: [action] },
      global: {
        stubs: {
          UTable: table,
          UserIdentity: { props: ['user'], template: '<span>{{user.name}}</span>' }
        }
      }
    })
    expect(wrapper.text()).not.toContain(action.description)
    executed.value = false
    await nextTick()
    expect(wrapper.text()).toContain(action.description)
    expect(wrapper.text()).toContain(action.requestedBy.name)
    expect(wrapper.text()).toContain(action.dateCreated)
    await wrapper.getComponent({ name: 'UButton' }).trigger('click')
    expect(wrapper.emitted('view-details')).toEqual([[action]])
    executed.value = true
    await nextTick()
    expect(wrapper.text()).not.toContain(action.description)
    expect(wrapper.findComponent({ name: 'UButton' }).exists()).toBe(false)
  })
})
