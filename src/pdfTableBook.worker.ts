import { tableBook } from './pdfTableBook'
self.onmessage = ({ data }) => {
  try {
    const bytes = tableBook(data)
    self.postMessage(bytes, { transfer: [bytes.buffer] })
  } catch {
    self.postMessage(null)
  }
}
