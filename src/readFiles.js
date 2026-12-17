export function readFiles(files, isoDates = false) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./import.worker.js', import.meta.url), {
      type: 'module',
    })
    const done = (error) => {
      clearTimeout(timer)
      worker.terminate()
      if (error) reject(new Error(error))
    }
    const timer = setTimeout(() => done('Import timed out. Try a smaller file.'), 30000)
    worker.onerror = () => done('Import failed. Check the file format and try again.')
    worker.onmessage = ({ data }) => {
      done(data.error)
      if (data.data) resolve(data.data)
    }
    worker.postMessage({ files, isoDates })
  })
}
