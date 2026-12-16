import { parse, group, CsvError, type Sheet, type Split } from './csv.ts'
import { archive } from './archive.ts'

export type Preview = Omit<Sheet, 'rows'> & { rows: string[][]; total: number }
export type Summary = Omit<Split, 'groups'> & {
  groups: { key: string; file: string; count: number; sample: string[][] }[]
}
let sheet: Sheet
let split: Split
const excerpt = (row: string[]) => row.map((v) => (v.length > 160 ? v.slice(0, 160) + '…' : v))

self.onmessage = async ({ data }) => {
  const send = (payload: object, transfer: Transferable[] = []) =>
    self.postMessage({ run: data.run, ...payload }, { transfer })
  try {
    if (data.file) {
      sheet = parse(new Uint8Array(await data.file.arrayBuffer()), data.sep)
      const preview: Preview = {
        ...sheet,
        rows: sheet.rows.slice(0, 5).map(excerpt),
        total: sheet.rows.length,
      }
      send({ preview })
    } else if (data.column != null) {
      split = group(sheet, data.column)
      const summary: Summary = {
        ...split,
        groups: split.groups.map(({ key, file, indices }) => ({
          key,
          file,
          count: indices.length,
          sample: indices.slice(0, 3).map((i) => excerpt(sheet.rows[i])),
        })),
      }
      send({ summary })
    } else {
      let previous = -1
      const bytes = archive(sheet, split, (progress) => {
        if (progress !== previous) send({ progress })
        previous = progress
      })
      send(data.paid ? { paidZip: bytes } : { zip: bytes }, [bytes.buffer])
    }
  } catch (error) {
    send({
      error:
        error instanceof CsvError
          ? error.message
          : 'Processing failed. Try again or choose a smaller CSV.',
    })
  }
}
