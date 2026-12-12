import { computed, reactive, ref, watch } from 'vue'
import { vi } from 'vitest'

export function stubVueAutoImports() {
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('reactive', reactive)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('watch', watch)
}

const slots = { template: '<section><slot name="leading" /><slot name="header" /><slot /><slot name="right" /><slot name="trailing" /><slot name="footer" /></section>' }

export const formStubs = {
  UCard: slots,
  UPageCard: slots,
  UFormField: slots,
  UTooltip: slots,
  UDashboardPanel: slots,
  UDashboardNavbar: slots,
  UForm: {
    props: ['state', 'schema', 'validate'],
    emits: ['submit'],
    template: '<form @submit.prevent="$emit(\'submit\', { data: state })"><slot /></form>'
  },
  UButton: { props: ['label', 'loading', 'disabled', 'icon'], template: '<button :disabled="disabled" :data-icon="icon">{{label}}<slot /></button>' },
  UInput: { props: ['modelValue'], emits: ['update:modelValue'], template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)">' },
  UTextarea: { props: ['modelValue'], emits: ['update:modelValue'], template: '<textarea :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />' },
  UModal: {
    props: ['open', 'title'],
    emits: ['update:open'],
    template: '<section><span @click="$emit(\'update:open\', true)"><slot /></span><article v-if="open"><h2>{{title}}</h2><slot name="body" /><slot name="content" /></article></section>'
  },
  USelect: { props: ['modelValue', 'items', 'disabled'], emits: ['update:modelValue'], template: '<select :disabled="disabled" />' },
  USelectMenu: { props: ['modelValue', 'items', 'disabled'], emits: ['update:modelValue'], template: '<div><select :disabled="disabled" /><slot name="empty" /></div>' },
  UIcon: true,
  USeparator: true,
  UAvatar: true
}
