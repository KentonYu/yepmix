// Shared by checkout UI and Worker. Product IDs and order totals are never chosen by clients.
export const offers = {
  csv: { slug: 'split-csv-by-column', limit: 3, unit: 'groups' },
  excel: { slug: 'split-excel-by-column', limit: 3, unit: 'groups' },
  lookup: { slug: 'excel-lookup-merge', limit: 500, unit: 'main rows' },
  bars: { slug: 'bulk-barcode-generator', limit: 20, unit: 'labels' },
} as const
export type Plan = 'single' | 'day' | 'month'
// Test products have existing orders at the previous rates.
export const cents = {
  prod: { single: 100, day: 299, month: 599 },
  test: { single: 199, day: 399, month: 699 },
} as const
export type ToolId = keyof typeof offers
export function isTool(id: unknown): id is ToolId {
  return typeof id === 'string' && Object.hasOwn(offers, id)
}
export function requiresPayment(id: string, count: number, sample: boolean) {
  return !sample && isTool(id) && count > offers[id].limit
}
export const offerFor = (slug: string) =>
  (Object.keys(offers) as ToolId[]).find((id) => offers[id].slug === slug)
