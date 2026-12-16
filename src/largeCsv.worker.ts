import { prepareLarge } from './largeCsv'
self.onmessage = async ({ data: { file, options } }) => {
  try {
    let last = -1
    const result = await prepareLarge(file, options, (ratio) => {
      const percent = Math.floor(100 * ratio)
      if (percent !== last) postMessage({ percent: (last = percent) })
    })
    postMessage({ result })
  } catch (e) {
    postMessage({ error: e instanceof Error ? e.message : 'Check format' })
  }
}
