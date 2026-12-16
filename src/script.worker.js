import { runScript } from './scriptRuntime.js'

self.onmessage = async ({ data }) => {
  try {
    postMessage({ output: await runScript(data, data.preview ? 5000 : 20000) })
  } catch (e) {
    postMessage({ error: String(e?.message || e || 'Script failed.').slice(0, 600) })
  }
}
