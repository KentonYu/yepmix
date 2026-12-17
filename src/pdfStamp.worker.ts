import { processJob } from './stampPdf'
import type { JobMessage } from './stamp'
self.onmessage = async (event: MessageEvent<JobMessage>) => {
  try {
    const result = await processJob(event.data, (i) => self.postMessage({ index: i }))
    self.postMessage({ result }, { transfer: 'bytes' in result ? [result.bytes.buffer] : [] })
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'Could not process the PDF.' })
  }
}
