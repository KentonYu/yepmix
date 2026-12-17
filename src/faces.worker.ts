import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm'
import bridge from '../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url'
import wasm from '../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url'
import model from './media/yunet-2023mar.onnx?url'
import { locate, side } from './faces'

env.wasm.numThreads = 1
env.wasm.wasmPaths = {
  mjs: new URL(bridge, self.location.href).href,
  wasm: new URL(wasm, self.location.href).href,
}
let session: InferenceSession | undefined
self.onmessage = async ({ data: { pixels, threshold, width, height } }) => {
  try {
    session ??= await InferenceSession.create(new URL(model, self.location.href).href, {
      executionProviders: ['wasm'],
    })
    const n = side * side
    const bgr = new Float32Array(3 * n)
    for (let i = 0; i < n; i++) {
      bgr[i] = pixels[4 * i + 2]
      bgr[i + n] = pixels[4 * i + 1]
      bgr[i + 2 * n] = pixels[4 * i]
    }
    const result = await session.run({
      [session.inputNames[0]]: new Tensor('float32', bgr, [1, 3, side, side]),
    })
    self.postMessage(locate((name) => result[name].data as Float32Array, threshold, width, height))
  } catch {
    self.postMessage(null)
  }
}
