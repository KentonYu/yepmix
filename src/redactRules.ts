import type { Box } from './pdfFinance.ts'
export const scopes = ['Every page', 'Same page number', 'This file', 'This page only'] as const
export type Mask = { file: number; page: number; box: Box; scope: (typeof scopes)[number] }
export function targets(m: Mask, file: number, page: number) {
  switch (m.scope) {
    case 'Every page':
      return true
    case 'Same page number':
      return page === m.page
    case 'This file':
      return file === m.file
    case 'This page only':
      return file === m.file && page === m.page
  }
}
