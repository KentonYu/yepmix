// Shared by checkout UI and Worker. Product IDs and order totals are never chosen by clients.
export const offers = {
  csv: { slug: 'split-csv-by-column', limit: 3, cents: 199, unit: 'groups' },
  excel: { slug: 'split-excel-by-column', limit: 3, cents: 199, unit: 'groups' },
  lookup: { slug: 'excel-lookup-merge', limit: 500, cents: 199, unit: 'main rows' },
  bars: { slug: 'bulk-barcode-generator', limit: 20, cents: 199, unit: 'labels' },
} as const
export type Plan = 'single' | 'day' | 'month'
export const monthCents = 699
export const dayCents = 399
export type ToolId = keyof typeof offers
export function isTool(id: unknown): id is ToolId {
  return typeof id === 'string' && Object.hasOwn(offers, id)
}
export function requiresPayment(id: string, count: number, sample: boolean) {
  return !sample && isTool(id) && count > offers[id].limit
}
export const price = (id: ToolId, plan: Plan = 'single') =>
  '$' +
  ((plan === 'month' ? monthCents : plan === 'day' ? dayCents : offers[id].cents) / 100).toFixed(2)
export const offerFor = (slug: string) =>
  (Object.keys(offers) as ToolId[]).find((id) => offers[id].slug === slug)
