import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import UserMenu from '~/components/UserMenu.vue'
import { stubVueAutoImports } from './dashboardFormStubs'

const address = ref<string>()
const clearAuth = vi.fn()
const signOut = vi.fn()
vi.mock('~/stores/useAuthStore', () => ({ useAuthStore: () => ({ address, clearAuth }) }))
vi.mock('~/composables/useSiwe', () => ({ useSiwe: () => ({ signOut }) }))

type MenuAction = {
  label: string
  checked?: boolean
  chip?: string
  onSelect?: (event: Event) => void
  onUpdateChecked?: (checked: boolean) => void
  children?: MenuAction[]
}
const dropdown = {
  props: ['items', 'ui'],
  template: '<section><slot/><slot name="chip-leading" :item="{chip: \'blue\'}"/></section>'
}
const button = { props: ['label', 'square', 'avatar'], template: '<button>{{label}}</button>' }
afterEach(() => vi.unstubAllGlobals())
describe('user menu preferences', () => {
  it('shows the active wallet and applies appearance and color selections', async () => {
    stubVueAutoImports()
    address.value = undefined
    const colors = { primary: 'blue', neutral: 'neutral' }
    const mode = { value: 'light', preference: 'system' }
    vi.stubGlobal('useColorMode', () => mode)
    vi.stubGlobal('useAppConfig', () => ({ ui: { colors } }))
    vi.stubGlobal('useRouter', () => ({ push: vi.fn() }))
    const menu = mount(UserMenu, { global: { stubs: { UDropdownMenu: dropdown, UButton: button } } })
    const trigger = menu.getComponent(button)
    expect(trigger.text()).toBe('Admin')
    expect(trigger.props('avatar')).toBeUndefined()
    let items = menu.getComponent(dropdown).props('items') as MenuAction[][]
    const section = (name: string) => items.flat().find(item => item.label === name)!.children!
    const choose = (action: MenuAction) => {
      const event = new Event('click', { cancelable: true })
      action.onSelect!(event)
      expect(event.defaultPrevented).toBe(true)
    }
    for (const [group, color] of [['Primary', 'red'], ['Neutral', 'stone']] as const) {
      const picker = section('Theme').find(item => item.label === group)!
      if (group === 'Neutral') expect(picker.chip).toBe('old-neutral')
      choose(picker.children!.find(item => item.label === color)!)
    }
    expect(colors).toEqual({ primary: 'red', neutral: 'stone' })
    const light = section('Appearance').find(item => item.label === 'Light')!
    const dark = section('Appearance').find(item => item.label === 'Dark')!
    choose(light)
    expect(mode.preference).toBe('light')
    dark.onUpdateChecked!(false)
    expect(mode.preference).toBe('light')
    dark.onUpdateChecked!(true)
    choose(dark)
    expect(mode.preference).toBe('dark')
    address.value = '0x1111111111111111111111111111111111112222'
    await menu.vm.$nextTick()
    expect(trigger.text()).toBe('0x1111...2222')
    expect(trigger.props('avatar')).toMatchObject({ alt: '0x1111...2222' })
    items = menu.getComponent(dropdown).props('items') as MenuAction[][]
    expect(section('Theme').find(item => item.label === 'Neutral')!.chip).toBe('stone')
    await menu.setProps({ collapsed: true })
    expect(trigger.props('square')).toBe(true)
    expect(trigger.props('label')).toBeUndefined()
    menu.unmount()
  })
})
