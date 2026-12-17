import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
GlobalWorkerOptions.workerSrc = worker
export async function renderPage(data: Uint8Array<ArrayBuffer>, page: number, signal: AbortSignal) {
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
