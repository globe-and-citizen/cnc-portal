export function revertText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined
}

function amountDetail(value: unknown, label: string, suffix = ''): string | undefined {
  const validAmount =
    (typeof value === 'bigint' && value >= 0n) ||
    (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) ||
    (typeof value === 'string' && /^\d+$/.test(value))
  return validAmount ? `${label} ${value.toString()}${suffix}` : undefined
}

function withDetails(reason: string, ...details: (string | undefined)[]): string {
  const suffix = details.filter(Boolean).join(', ')
  return suffix ? `${reason} — ${suffix}` : reason
}

export function balanceMessage(
  reason: string,
  needed: unknown,
  available: unknown,
  suffix = ' available'
): string {
  return withDetails(reason, amountDetail(needed, 'needs'), amountDetail(available, 'only', suffix))
}

export function expectedAmountMessage(reason: string, args?: readonly unknown[]): string {
  return withDetails(reason, amountDetail(args?.[0], 'expected'), amountDetail(args?.[1], 'got'))
}
