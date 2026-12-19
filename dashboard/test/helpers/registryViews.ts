export const registryStubs = {
  UPageCard: { props: ['title'], template: '<section><header><slot name="header" />{{ title }}</header><slot /></section>' },
  UPageGrid: { template: '<div><slot /></div>' },
  UBadge: { template: '<b><slot /></b>' },
  UButton: { props: ['label'], template: '<button>{{ label }}<slot /></button>' },
  ULink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
  UAlert: { props: ['title', 'description'], template: '<aside>{{ title }} {{ description }}</aside>' },
  UTooltip: { props: ['text'], template: '<span :title="text"><slot /></span>' },
  USkeleton: { template: '<i data-skeleton />' },
  UIcon: true,
  CopyButton: { props: ['value', 'label'], template: '<button :data-copy="value">{{ label }}</button>' },
  UserIdentity: { props: ['address'], template: '<span data-user>{{ address }}</span>' },
  UTable: {
    props: ['data', 'columns'],
    template: '<table><tbody><tr v-for="(row, index) in data" :key="index"><td v-for="col in columns" :key="col.accessorKey || col.id"><slot :name="(col.accessorKey || col.id) + \'-cell\'" :row="{original:row}">{{ row[col.accessorKey] }}</slot></td></tr></tbody></table>'
  }
}
