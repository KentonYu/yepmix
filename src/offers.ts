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
// Keep original checkout IDs and batch keys for existing receipts.
export const monthlyAllowance = 3
export const toolSlugs = {
  csv: offers.csv.slug,
  excel: offers.excel.slug,
  lookup: offers.lookup.slug,
  bars: offers.bars.slug,
  compare: 'compare-excel-files',
  merge: 'merge-csv-files',
  clean: 'remove-duplicates-csv',
  margin: 'margin-calculator',
  unit: 'unit-price-calculator',
  discount: 'discount-calculator',
  sku: 'sku-generator',
  reorder: 'inventory-reorder-calculator',
  abc: 'abc-inventory-analysis',
  fees: 'marketplace-fee-calculator',
  roas: 'roas-calculator',
  currency: 'currency-converter',
  tax: 'sales-tax-calculator',
  breakeven: 'break-even-calculator',
  redact: 'image-redactor',
  pdfmask: 'batch-pdf-redactor',
  pdfform: 'bulk-fill-pdf-forms',
  pdfbill: 'invoice-quote-generator',
  invoices: 'invoice-to-excel',
  aging: 'accounts-receivable-aging',
  categories: 'bank-transaction-categorizer',
  duplicates: 'duplicate-payment-finder',
  mergepdf: 'merge-organize-pdf',
  compresspdf: 'compress-scanned-pdf',
  imagepdf: 'images-to-pdf',
  pdfimages: 'pdf-to-images',
  pdfcompare: 'compare-pdf-files',
  pdftext: 'pdf-to-text-ocr',
  reconcile: 'invoice-reconciliation',
  bankpdf: 'bank-statement-to-excel',
  pdftables: 'pdf-to-excel',
  pdfsplit: 'split-rename-pdf',
  pdfstamp: 'batch-pdf-watermark',
  packing: 'packing-slip-generator',
  addresses: 'address-label-maker',
  photos: 'bulk-product-photo-editor',
  faces: 'face-redactor',
  etsy: 'etsy-fee-calculator',
  ebay: 'ebay-fee-calculator',
  editor: 'csv-editor',
  diff: 'csv-diff',
  json: 'json-to-csv',
  sqlite: 'csv-to-sqlite',
  company: 'company-name-cleaner',
  orderprofit: 'order-profit-report',
  returns: 'product-return-rates',
  basket: 'market-basket-analysis',
  cohorts: 'customer-retention-cohorts',
  rfm: 'rfm-customer-segmentation',
  coupon: 'coupon-performance',
  fulfil: 'shipping-delay-report',
  adprofit: 'campaign-contribution',
  payout: 'marketplace-payout-audit',
  freight: 'shipping-cost-recovery',
  picklist: 'warehouse-pick-list',
  components: 'bundle-component-demand',
  variance: 'stock-count-variance',
  transfer: 'stock-transfer-planner',
  valuation: 'weighted-stock-valuation',
  dormant: 'slow-moving-stock',
  expiry: 'fefo-batch-allocation',
  gmroi: 'inventory-roi-report',
  otif: 'supplier-otif-report',
  openpo: 'open-purchase-orders',
  threeway: 'three-way-invoice-match',
  bids: 'supplier-quote-comparison',
  landed: 'landed-cost-allocation',
  ppv: 'purchase-price-variance',
  tiers: 'volume-price-breaks',
  repricing: 'catalog-price-update',
  waterfall: 'price-waterfall',
  floor: 'minimum-selling-prices',
  spend: 'supplier-spend-concentration',
  marketindex: 'price-benchmark',
  budgets: 'budget-vs-actual',
  pl: 'monthly-profit-loss',
  cash: 'cash-flow-forecast',
  payables: 'vendor-payment-calendar',
  terms: 'early-payment-discounts',
  taxaudit: 'sales-tax-audit',
  journal: 'journal-balance-check',
  assets: 'depreciation-schedule',
  deferral: 'revenue-recognition-schedule',
  loans: 'loan-amortization-schedule',
  allocate: 'shared-expense-allocation',
  timesheets: 'timesheet-cost-report',
  crosstab: 'pivot-table-builder',
  unpivot: 'unpivot-spreadsheet',
  sequences: 'missing-invoice-numbers',
  conflicts: 'conflicting-records',
  mailcheck: 'email-list-audit',
  gtin: 'gtin-check-digit-audit',
  trees: 'flatten-category-hierarchy',
  quality: 'spreadsheet-completeness',
  pseudonym: 'pseudonymize-spreadsheet',
  phone: 'phone-number-extractor',
} as const
export type LegacyTool = keyof typeof offers
export type ToolId = keyof typeof toolSlugs
export function toolFor(slug: string) {
  return (Object.keys(toolSlugs) as ToolId[]).find((id) => toolSlugs[id] === slug)
}
export function isLegacy(id: unknown): id is LegacyTool {
  return typeof id === 'string' && Object.hasOwn(offers, id)
}
export function isTool(id: unknown): id is ToolId {
  return typeof id === 'string' && Object.hasOwn(toolSlugs, id)
}
export function requiresPayment(id: string, count: number, sample: boolean) {
  return !sample && isLegacy(id) && count > offers[id].limit
}
export const offerFor = (slug: string) =>
  (Object.keys(offers) as LegacyTool[]).find((id) => offers[id].slug === slug)
