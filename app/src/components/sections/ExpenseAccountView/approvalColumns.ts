/** The schedule, budget and memo of a spending approval, shared by both approval tables. */
const APPROVAL_DETAIL_COLUMNS = [
  { accessorKey: 'startDate', header: 'Start Date', enableSorting: true },
  { accessorKey: 'endDate', header: 'End Date', enableSorting: true },
  { accessorKey: 'frequencyType', header: 'Frequency', enableSorting: false },
  { accessorKey: 'amountTransferred', header: 'Max Amount', enableSorting: false },
  { accessorKey: 'memo', header: 'Memo', enableSorting: false }
]

const ACTION_COLUMN = { accessorKey: 'action', header: 'Action', enableSorting: false }

/** Every member's approvals, as the company sees them. */
export const SPENDING_APPROVAL_COLUMNS = [
  { accessorKey: 'member', header: 'Member', enableSorting: false },
  ...APPROVAL_DETAIL_COLUMNS,
  { accessorKey: 'status', header: 'Status' },
  ACTION_COLUMN
]

/** The connected member's own approvals. */
export const MY_APPROVAL_COLUMNS = [
  ...APPROVAL_DETAIL_COLUMNS,
  { accessorKey: 'status', header: 'Status', enableSorting: false },
  ACTION_COLUMN
]
