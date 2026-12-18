import { track } from './usage.ts'
// All result downloads pass through this single application boundary.
// Configuration files and templates opt out explicitly at their call sites.
export type Identity = {
  file?: Blob
  sep?: string
  column?: number
  sample?: boolean
  included?: boolean
  onSave?: () => void
}
type ResultRequest = {
  legacy?: import('./batches').LegacyInput
  file: Blob
  sep: string
  column: number
  interactive: boolean
  valid: () => boolean
  update: (state: 'open' | 'locked' | 'failed') => void
}
export type Delivery = Identity & { name: string; blob: Blob; result?: ResultRequest }
export async function checkResult(result: ResultRequest) {
  if (!deliver) throw Error('Access unavailable')
  return deliver({
    name: '',
    blob: result.file,
    file: result.file,
    sep: result.sep,
    column: result.column,
    result,
  })
}
let deliver: ((job: Delivery) => Promise<void>) | undefined
export function registerDownloads(handler: (job: Delivery) => Promise<void>) {
  deliver = handler
  return () => {
    if (deliver === handler) deliver = undefined
  }
}

export function dispatchFile({ name, blob, onSave, sample, included }: Delivery) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  try {
    a.click()
  } finally {
    setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  }
  if (!sample && !included) track('download')
  onSave?.()
}
const identities = new WeakMap<object, Identity>()
export function labelResult(output: unknown, identity: Identity) {
  if (output instanceof Blob || ArrayBuffer.isView(output)) identities.set(output, identity)
}
export function save(
  name: string,
  data: BlobPart,
  type = 'application/octet-stream',
  identity: Identity | null = {},
) {
  const blob = data instanceof Blob ? data : new Blob([data], { type })
  const job = {
    name,
    blob,
    ...(typeof data === 'object' ? identities.get(data) : undefined),
    ...identity,
  }
  if (job.sample || job.included) {
    dispatchFile(job)
    return
  }
  if (!deliver) throw Error('Export unavailable')
  return deliver(job)
}
