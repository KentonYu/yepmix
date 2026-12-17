import { box, type Box } from './redaction.ts'

export const side = 640
type Hit = Box & { score: number }

// YuNet uses stride-specific objectness and class scores and BGR pixels.
export function locate(
  read: (name: string) => Float32Array,
  threshold: number,
  width: number,
  height: number,
) {
  const hits: Hit[] = []
  const scale = Math.max(width, height) / side
  for (const stride of [8, 16, 32]) {
    const grid = side / stride
    const cls = read('cls_' + stride),
      obj = read('obj_' + stride),
      rect = read('bbox_' + stride)
    for (let i = 0; i < grid * grid; i++) {
      const score = Math.sqrt(Math.max(0, cls[i]) * Math.max(0, obj[i]))
      if (!(score >= threshold)) continue
      const x = ((i % grid) + rect[4 * i]) * stride * scale
      const y = (Math.floor(i / grid) + rect[4 * i + 1]) * stride * scale
      const w = Math.exp(rect[4 * i + 2]) * stride * scale
      const h = Math.exp(rect[4 * i + 3]) * stride * scale
      if (x < 0 || y < 0 || x >= width || y >= height) continue
      hits.push({ score, x: x - w / 2, y: y - h / 2, w, h })
    }
  }
  const kept: Hit[] = []
  for (const h of hits.sort((a, b) => b.score - a.score)) {
    if (
      kept.some((k) => {
        const overlap =
          Math.max(0, Math.min(k.x + k.w, h.x + h.w) - Math.max(k.x, h.x)) *
          Math.max(0, Math.min(k.y + k.h, h.y + h.h) - Math.max(k.y, h.y))
        return overlap > 0.3 * (k.w * k.h + h.w * h.h - overlap)
      })
    )
      continue
    kept.push(h)
  }
  return kept.map(({ x, y, w, h }) =>
    box(
      { x: Math.max(0, x - 0.18 * w), y: Math.max(0, y - 0.23 * h) },
      { x: Math.min(width, x + 1.18 * w), y: Math.min(height, y + 1.15 * h) },
    ),
  )
}
