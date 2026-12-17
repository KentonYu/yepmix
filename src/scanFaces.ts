import { canvas, context, render, type Box, type Mask, type Source } from './redaction'
import { side } from './faces'
export async function scanFaces(
  items: { source: Source; masks: Mask[] }[],
  threshold: number,
  progress: (i: number, p: number) => void,
  signal: AbortSignal,
) {
  const worker = new Worker(new URL('./faces.worker.ts', import.meta.url), { type: 'module' })
  const out: Box[][] = []
  const input = canvas(side, side)
  try {
    for (const [i, item] of items.entries()) {
      signal.throwIfAborted()
      progress(i, 0)
      const { width, height } = item.source
      const ratio = side / Math.max(width, height)
      const ctx = context(input)
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, side, side)
      const image = item.masks.length ? render(item.source, item.masks) : item.source
      ctx.drawImage(image, 0, 0, width * ratio, height * ratio)
      if (image !== item.source && image instanceof HTMLCanvasElement) image.width = 0
      const pixels = ctx.getImageData(0, 0, side, side).data
      const result = await new Promise<Box[]>((resolve, reject) => {
        const abort = () => reject(Error('cancel'))
        signal.addEventListener('abort', abort, { once: true })
        worker.onmessage = ({ data }) => {
          signal.removeEventListener('abort', abort)
          if (!Array.isArray(data)) reject(Error('scan'))
          else resolve(data)
        }
        worker.onerror = () => reject(Error('scan'))
        worker.postMessage({ pixels, threshold, width, height }, [pixels.buffer])
      })
      out.push(result)
      progress(i, 100)
    }
    return out
  } finally {
    worker.terminate()
    input.width = 0
  }
}
