import { PRESETS, probeImage, quantizePng } from './image-compress'
import type { PresetId } from './image-compress'

/** 压缩放在 Worker 里跑，大图要算一两秒，放主线程会卡住页面 */

export interface JobRequest {
  id: number
  file: File
  preset: PresetId
  /** 已经压过的图也重新压一遍 */
  force: boolean
}

export type JobResult =
  | { type: 'done'; blob: Blob; w: number; h: number; colors: number; error: number }
  /** 压完不比原图小，保留原图 */
  | { type: 'keep'; w: number; h: number }
  | { type: 'skip'; note: string }
  | { type: 'fail'; note: string }

export type JobReply = { id: number } & JobResult

async function compress({ file, preset, force }: JobRequest): Promise<JobResult> {
  const data = new Uint8Array(await file.arrayBuffer())
  const probe = probeImage(data)
  if (!probe) return { type: 'fail', note: '文件内容不是 PNG / JPG / WebP' }
  if (probe.animated) return { type: 'skip', note: '动图，压缩会只剩第一帧' }
  if (probe.compressed && !force) return { type: 'skip', note: '已经压过' }

  // 用识别出来的真实格式解码，扩展名写错的图也能处理
  const mime = `image/${probe.kind}`
  const bitmap = await createImageBitmap(new Blob([data], { type: mime })).catch(() => null)
  if (!bitmap) return { type: 'fail', note: '图片打不开，文件可能已损坏' }
  const { width: w, height: h } = bitmap
  const canvas = new OffscreenCanvas(w, h)
  const ctx = canvas.getContext('2d', { willReadFrequently: probe.kind === 'png' })
  if (!ctx) return { type: 'fail', note: `图片太大（${w}×${h}），浏览器画不下` }
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()

  const settings = PRESETS[preset]
  let blob: Blob
  let colors = 0
  let error = 0
  if (probe.kind === 'png') {
    const px = ctx.getImageData(0, 0, w, h).data
    const out = quantizePng(new Uint8Array(px.buffer), w, h, settings)
    blob = new Blob([out.png as BlobPart], { type: mime })
    colors = out.colors
    error = out.error
  } else {
    blob = await canvas.convertToBlob({ type: mime, quality: settings.lossy })
    // 不支持的格式浏览器会悄悄改成 PNG
    if (blob.type !== mime) return { type: 'fail', note: '这个浏览器不能输出 WebP，请换 Chrome 或 Edge' }
  }
  return blob.size < file.size ? { type: 'done', blob, w, h, colors, error } : { type: 'keep', w, h }
}

self.onmessage = async (e: MessageEvent<JobRequest>) => {
  let result: JobResult
  try {
    result = await compress(e.data)
  } catch (err) {
    result = { type: 'fail', note: `处理时出错：${err instanceof Error ? err.message : String(err)}` }
  }
  self.postMessage({ id: e.data.id, ...result } satisfies JobReply)
}
