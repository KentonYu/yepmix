import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
GlobalWorkerOptions.workerSrc = worker
export async function renderPage(
  data: Uint8Array<ArrayBuffer>,
  page: number,
  signal: AbortSignal,
  count?: (n: number) => void,
) {
  const task = getDocument({
    data,
    useWasm: false,
    useWorkerFetch: false,
    enableXfa: false,
    maxImageSize: 32000000,
  })
  const stop = () => {
    void task.destroy()
  }
  signal.addEventListener('abort', stop, { once: true })
  try {
    const pdf = await task.promise
    count?.(pdf.numPages)
    const view = await pdf.getPage(page + 1)
    const initial = view.getViewport({ scale: 1 })
    const viewport = view.getViewport({
      scale: Math.min(1400 / initial.width, 1700 / initial.height),
    })
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    await view.render({ canvas, viewport }).promise
    return canvas.toDataURL('image/png')
  } finally {
    signal.removeEventListener('abort', stop)
    await task.destroy()
  }
}

export async function extractLines(
  file: File,
  pages: number,
  signal: AbortSignal,
  progress: (n: number) => void,
) {
  const data = await file.arrayBuffer()
  signal.throwIfAborted()
  const task = getDocument({ data, useWasm: false, useWorkerFetch: false, enableXfa: false })
  const stop = () => {
    void task.destroy()
  }
  signal.addEventListener('abort', stop, { once: true })
  const output: string[][] = []
  try {
    const pdf = await task.promise
    if (pdf.numPages !== pages) throw Error('Could not process the PDF.')
    for (let i = 1; i <= pages; i++) {
      signal.throwIfAborted()
      progress(i)
      const page = await pdf.getPage(i)
      const lines: string[] = []
      try {
        const content = await page.getTextContent()
        let line = '',
          lastY: number | undefined,
          chars = 0
        function flush() {
          if (line.trim()) lines.push(line.trim())
          line = ''
        }
        for (const item of content.items) {
          if (!('str' in item)) continue
          const y = item.transform[5]
          if (lastY !== undefined && Math.abs(lastY - y) > Math.max(2, item.height * 0.6)) flush()
          if (chars > 24000 || lines.length >= 400) break
          line += item.str.slice(0, 24000 - chars)
          chars += item.str.length
          if (item.hasEOL) flush()
          lastY = y
        }
        flush()
      } catch {
        signal.throwIfAborted()
      } finally {
        page.cleanup()
      }
      output.push(lines)
    }
    return output
  } finally {
    signal.removeEventListener('abort', stop)
    if (!signal.aborted) await task.destroy()
  }
}
