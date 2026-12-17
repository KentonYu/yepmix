import type { Settings, Result, JobMessage } from './stamp'
export async function watermark(o: Settings) {
  const text = o.mark.trim()
  if (!text) return
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const font = 'bold 120px Arial, sans-serif'
  ctx.font = font
  const scale = Math.min(1, 3500 / (ctx.measureText(text).width + 32))
  canvas.width = Math.ceil((ctx.measureText(text).width + 32) * scale)
  canvas.height = Math.ceil(180 * scale)
  ctx.scale(scale, scale)
  ctx.font = font
  ctx.fillStyle = o.color
  ctx.fillText(text, 16, 132)
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error('Could not process the PDF.')))),
  )
  return new Uint8Array(await blob.arrayBuffer())
}
export function processInWorker(
  job: JobMessage,
  signal: AbortSignal,
  progress?: (n: number) => void,
) {
  return new Promise<Result>((resolve, reject) => {
    signal.throwIfAborted()
    const worker = new Worker(new URL('./pdfStamp.worker.ts', import.meta.url), { type: 'module' })
    const abort = () => finish('Could not process the PDF.')
    const timer = setTimeout(abort, 120000)
    function finish(error?: string, result?: Result) {
      clearTimeout(timer)
      signal.removeEventListener('abort', abort)
      worker.terminate()
      if (result) resolve(result)
      else reject(Error(error))
    }
    signal.addEventListener('abort', abort, { once: true })
    worker.onerror = abort
    worker.onmessage = ({ data }) => {
      if (data.index !== undefined) progress?.(data.index)
      else finish(data.error, data.result)
    }
    worker.postMessage(job)
  })
}
