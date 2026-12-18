// Finite wire vocabulary. There is deliberately no field for a URL, free text or ID.
export const pages = ['home', 'pricing', 'privacy', 'terms', 'refunds', 'contact', 'help'] as const
export const stages = [
  'view',
  'search',
  'tool_start',
  'calculation',
  'process_error',
  'result_ready',
  'free_unlock',
  'repeat',
  'paid_access',
  'paywall',
  'unlock_click',
  'checkout',
  'checkout_error',
  'access_error',
  'download',
] as const
export type Stage = (typeof stages)[number]
