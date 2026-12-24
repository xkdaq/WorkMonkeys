import { zlibSync } from 'fflate'

/**
 * 图片压缩核心：把真彩色 PNG 量化成最多 256 色的调色板 PNG（和 TinyPNG 是同一类做法）。
 *
 * 纯计算、不碰 DOM，方便放进 Worker，也能直接用 Node 跑。步骤：
 *   1. 颜色本来就不超过上限 → 直接转调色板，无损
 *   2. 否则按方差切分出初始调色板，再用加权 k-means 收敛
 *   3. 误差扩散抖动，让渐变不出现一圈圈的色带
 *   4. 写成索引色 PNG，颜色很少时用更低的位深
 *
 * 颜色统一在「预乘 alpha」空间里比较：越透明的像素，颜色差异越不重要。
 *
 * 全透明和完全不透明的像素必须原样保留，差一点点都看得出来（阴影图四角发灰、实心图透底）。
 * 所以全透明单独占一个颜色；不透明的像素单独聚类，也只从不透明的颜色里选。
 */

/* ---------------- 档位 ---------------- */

export interface Settings {
  /** 调色板颜色数上限，2~256 */
  colors: number
  /** 误差往外传的比例 0~1。越大渐变越平滑，但噪点多、文件大 */
  dither: number
  /** 和前一个像素的颜色差在这个范围内就沿用前一个，连续的相同像素更好压 */
  hold: number
  /** JPG / WebP 走浏览器自带编码器时的质量 0~1 */
  lossy: number
}

export type PresetId = 'high' | 'normal' | 'small'

/** 数值是拿一批真实切图和 TinyPNG 的结果对比调出来的：normal 与它体积相当、误差更低 */
export const PRESETS: Record<PresetId, Settings> = {
  high: { colors: 256, dither: 0.9, hold: 1, lossy: 0.88 },
  normal: { colors: 256, dither: 0.7, hold: 2, lossy: 0.8 },
  small: { colors: 128, dither: 0.5, hold: 2.5, lossy: 0.68 },
}

/** 可见误差超过这个值就提醒人工看一眼（见 visibleError） */
export const ERROR_WARN = 1.5

/* ---------------- 识别文件 ---------------- */

export type ImageKind = 'png' | 'jpeg' | 'webp'

export interface ImageProbe {
  kind: ImageKind
  /** 动图（APNG / 动画 WebP）不能压，压了只剩第一帧 */
  animated: boolean
  /** 已经是有损压缩过的格式，再压只会掉画质 */
  compressed: boolean
}

const ascii = (d: Uint8Array, at: number, n: number) => String.fromCharCode(...d.subarray(at, at + n))
const u32 = (d: Uint8Array, at: number) => ((d[at] << 24) | (d[at + 1] << 16) | (d[at + 2] << 8) | d[at + 3]) >>> 0

/** 标准亮度量化表之和，用来反推 JPEG 的质量 */
const JPEG_LUMA_SUM = 3685

function probePng(d: Uint8Array): ImageProbe {
  let animated = false
  for (let at = 8; at + 8 <= d.length; ) {
    const type = ascii(d, at + 4, 4)
    if (type === 'acTL') animated = true
    if (type === 'IDAT' || type === 'IEND') break
    at += 12 + u32(d, at)
  }
  // IHDR 的 color type 固定在第 25 字节，3 = 调色板
  return { kind: 'png', animated, compressed: d[25] === 3 }
}

function probeJpeg(d: Uint8Array): ImageProbe {
  let compressed = false
  for (let at = 2; at + 4 <= d.length && d[at] === 0xff; ) {
    const marker = d[at + 1]
    const len = (d[at + 2] << 8) | d[at + 3]
    if (marker === 0xc2) compressed = true // 渐进式，基本都是压缩工具的产物
    if (marker === 0xdb && (d[at + 4] & 0x0f) === 0 && d[at + 4] >> 4 === 0) {
      let sum = 0
      for (let i = 0; i < 64; i++) sum += d[at + 5 + i]
      // 质量 90 时量化表约为标准表的 20%
      if (sum >= JPEG_LUMA_SUM * 0.2) compressed = true
    }
    if (marker === 0xda || marker === 0xc0 || marker === 0xc2) break
    at += 2 + len
  }
  return { kind: 'jpeg', animated: false, compressed }
}

function probeWebp(d: Uint8Array): ImageProbe {
  let animated = false
  let lossy = false
  for (let at = 12; at + 8 <= d.length; ) {
    const type = ascii(d, at, 4)
    const len = d[at + 4] | (d[at + 5] << 8) | (d[at + 6] << 16) | (d[at + 7] << 24)
    if (type === 'ANIM' || type === 'ANMF') animated = true
    if (type === 'VP8 ') lossy = true
    if (len < 0) break
    at += 8 + len + (len & 1)
  }
  return { kind: 'webp', animated, compressed: lossy }
}

/** 只看文件头判断格式，不信扩展名。认不出返回 null。 */
export function probeImage(d: Uint8Array): ImageProbe | null {
  if (d.length > 33 && u32(d, 0) === 0x89504e47) return probePng(d)
  if (d.length > 4 && d[0] === 0xff && d[1] === 0xd8) return probeJpeg(d)
  if (d.length > 16 && ascii(d, 0, 4) === 'RIFF' && ascii(d, 8, 4) === 'WEBP') return probeWebp(d)
  return null
}

/* ---------------- 调色板 ---------------- */

/** 每 4 个数一组：预乘后的 r、g、b 和 alpha */
type Colors = Float32Array

interface Bins {
  n: number
  color: Colors
  weight: Float32Array
}

/** 颜色数不超过 max 时返回精确调色板，否则返回 null */
function exactPalette(px: Uint32Array, max: number) {
  const seen = new Map<number, number>()
  const index = new Uint8Array(px.length)
  let last = -1
  let lastAt = 0
  for (let i = 0; i < px.length; i++) {
    const v = px[i]
    if (v !== last) {
      let at = seen.get(v)
      if (at === undefined) {
        if (seen.size >= max) return null
        at = seen.size
        seen.set(v, at)
      }
      last = v
      lastAt = at
    }
    index[i] = lastAt
  }
  return { index, rgba: new Uint8Array(Uint32Array.from(seen.keys()).buffer) }
}

/**
 * 把相近的像素合并成一个格子再统计，后面的聚类只需要处理格子，不用逐像素算。
 * 全透明像素不参与；不透明的单独成格，格子的 alpha 恰好是 255 就表示不透明。
 */
function histogram(rgba: Uint8Array): Bins {
  const total = rgba.length >> 2
  let size = 1024
  while (size < total * 2 && size < 1 << 22) size <<= 1
  const mask = size - 1
  const keys = new Int32Array(size).fill(-1)
  const slot = new Int32Array(size)
  let cap = 4096
  let sum = new Float64Array(cap * 5)
  let n = 0

  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3]
    if (a === 0) continue
    const m = a / 255
    const r = rgba[i] * m
    const g = rgba[i + 1] * m
    const b = rgba[i + 2] * m
    const key = ((r >> 2) << 18) | ((g >> 2) << 12) | ((b >> 2) << 6) | (a === 255 ? 64 << 18 : a >> 2)
    let h = (Math.imul(key, 0x9e3779b1) >>> 8) & mask
    while (keys[h] !== key && keys[h] !== -1) h = (h + 1) & mask
    if (keys[h] === -1) {
      keys[h] = key
      slot[h] = n++
      if (n > cap) {
        cap *= 2
        const bigger = new Float64Array(cap * 5)
        bigger.set(sum)
        sum = bigger
      }
    }
    const s = slot[h] * 5
    sum[s] += r
    sum[s + 1] += g
    sum[s + 2] += b
    sum[s + 3] += a
    sum[s + 4]++
  }

  const color = new Float32Array(n * 4)
  const weight = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const c = sum[i * 5 + 4]
    for (let k = 0; k < 4; k++) color[i * 4 + k] = sum[i * 5 + k] / c
    // 压低大面积颜色的权重，避免背景占满调色板、小图标没颜色可用
    weight[i] = c ** 0.75
  }
  return { n, color, weight }
}

interface Palette {
  /** 不透明的颜色都排在最前面 */
  pal: Colors
  /** 前多少个颜色是不透明的 */
  solid: number
}

/** 反复把「加权方差最大」的一组沿方差最大的通道切开，得到初始调色板 */
function splitPalette({ n, color, weight }: Bins, max: number): Palette {
  const all = Array.from({ length: n }, (_, i) => i)
  const opaque = all.filter((i) => color[i * 4 + 3] === 255)
  const order = Uint32Array.from([...opaque, ...all.filter((i) => color[i * 4 + 3] !== 255)])
  interface Box { from: number; to: number; mean: number[]; axis: number; score: number }

  const measure = (from: number, to: number): Box => {
    const s = [0, 0, 0, 0]
    const q = [0, 0, 0, 0]
    let w = 0
    for (let i = from; i < to; i++) {
      const at = order[i]
      const wi = weight[at]
      w += wi
      for (let k = 0; k < 4; k++) {
        const v = color[at * 4 + k]
        s[k] += v * wi
        q[k] += v * v * wi
      }
    }
    const mean = s.map((v) => v / w)
    const variance = q.map((v, k) => v - s[k] * mean[k])
    const axis = variance.indexOf(Math.max(...variance))
    return { from, to, mean, axis, score: to - from > 1 ? variance[axis] : 0 }
  }

  // 不透明和半透明从一开始就分成两组，后面只会越切越细，不会再混到一起
  const boxes = [[0, opaque.length], [opaque.length, n]].filter(([a, b]) => b > a).map(([a, b]) => measure(a, b))
  while (boxes.length < max) {
    let pick = 0
    for (let i = 1; i < boxes.length; i++) if (boxes[i].score > boxes[pick].score) pick = i
    const box = boxes[pick]
    if (box.score <= 0) break
    let lo = box.from
    let hi = box.to - 1
    while (lo <= hi) {
      if (color[order[lo] * 4 + box.axis] <= box.mean[box.axis]) lo++
      else {
        const t = order[lo]
        order[lo] = order[hi]
        order[hi--] = t
      }
    }
    if (lo === box.from || lo === box.to) {
      box.score = 0 // 浮点误差导致切不开，跳过这一组
      continue
    }
    boxes[pick] = measure(box.from, lo)
    boxes.push(measure(lo, box.to))
  }
  const isSolid = (b: Box) => b.from < opaque.length
  const sorted = [...boxes.filter(isSolid), ...boxes.filter((b) => !isSolid(b))]
  return { pal: Float32Array.from(sorted.flatMap((b) => b.mean)), solid: boxes.filter(isSolid).length }
}

/**
 * 最近颜色查找。先猜一个（通常是上一次的结果），再按「离它由近到远」检查邻居；
 * 由三角不等式，邻居距离超过当前误差两倍后就不可能更近，可以提前结束。
 */
function createFinder(pal: Colors) {
  const k = pal.length >> 2
  const near = new Uint8Array(k * k)
  const gap = new Float32Array(k * k)
  const row = new Float32Array(k)
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      let d = 0
      for (let c = 0; c < 4; c++) d += (pal[i * 4 + c] - pal[j * 4 + c]) ** 2
      row[j] = d
    }
    const sorted = Array.from({ length: k }, (_, j) => j).sort((x, y) => row[x] - row[y])
    for (let j = 0; j < k; j++) {
      near[i * k + j] = sorted[j]
      gap[i * k + j] = row[sorted[j]] / 4 // 存 (距离/2)²，省去开方
    }
  }
  return (r: number, g: number, b: number, a: number, guess: number) => {
    let at = guess * 4
    let best = guess
    let min = (pal[at] - r) ** 2 + (pal[at + 1] - g) ** 2 + (pal[at + 2] - b) ** 2 + (pal[at + 3] - a) ** 2
    const first = min
    const base = guess * k
    for (let j = 1; j < k && gap[base + j] < first; j++) {
      const c = near[base + j]
      at = c * 4
      const d = (pal[at] - r) ** 2 + (pal[at + 1] - g) ** 2 + (pal[at + 2] - b) ** 2 + (pal[at + 3] - a) ** 2
      if (d < min) {
        min = d
        best = c
      }
    }
    return best
  }
}

function refine(bins: Bins, { pal, solid }: Palette, rounds: number): Palette {
  const { n, color, weight } = bins
  const k = pal.length >> 2
  const owner = Uint8Array.from({ length: n }, (_, i) => (color[i * 4 + 3] === 255 ? 0 : solid))
  let cur = pal
  for (let round = 0; round < rounds; round++) {
    // 两组各找各的，不透明的颜色才不会被半透明的拉低
    const findSolid = createFinder(cur.subarray(0, solid * 4))
    const findSoft = createFinder(cur.subarray(solid * 4))
    const sum = new Float64Array(k * 5)
    for (let i = 0; i < n; i++) {
      const at = i * 4
      const o =
        color[at + 3] === 255
          ? findSolid(color[at], color[at + 1], color[at + 2], 255, owner[i])
          : solid + findSoft(color[at], color[at + 1], color[at + 2], color[at + 3], owner[i] - solid)
      owner[i] = o
      const w = weight[i]
      for (let c = 0; c < 4; c++) sum[o * 5 + c] += color[at + c] * w
      sum[o * 5 + 4] += w
    }
    const next = cur.slice()
    let moved = 0
    for (let o = 0; o < k; o++) {
      const w = sum[o * 5 + 4]
      if (w === 0) continue
      for (let c = 0; c < 4; c++) {
        const v = sum[o * 5 + c] / w
        moved += (v - next[o * 4 + c]) ** 2
        next[o * 4 + c] = v
      }
    }
    cur = next
    if (moved / k < 0.01) break
  }
  return { pal: cur, solid }
}

/** 预乘颜色 → 写进 PNG 的 8 位 RGBA */
function toBytes(pal: Colors): Uint8Array {
  const out = new Uint8Array(pal.length)
  for (let i = 0; i < pal.length; i += 4) {
    const a = Math.round(Math.min(255, Math.max(0, pal[i + 3])))
    if (a === 0) continue
    for (let c = 0; c < 3; c++) out[i + c] = Math.round(Math.min(255, Math.max(0, (pal[i + c] * 255) / a)))
    out[i + 3] = a
  }
  return out
}

/* ---------------- 映射与抖动 ---------------- */

/** 单通道累计误差上限，防止在硬边缘旁边甩出杂点 */
const MAX_CARRY = 24

/** bytes 是调色板，前 solid 个颜色不透明 */
function mapPixels(
  rgba: Uint8Array,
  w: number,
  h: number,
  bytes: Uint8Array,
  solid: number,
  { dither, hold }: Settings,
) {
  // 用取整后真正写进文件的颜色来算误差，才和最终显示一致
  const pal = new Float32Array(bytes.length)
  let clear = -1
  for (let i = 0; i < bytes.length; i += 4) {
    const m = bytes[i + 3] / 255
    pal[i] = bytes[i] * m
    pal[i + 1] = bytes[i + 1] * m
    pal[i + 2] = bytes[i + 2] * m
    pal[i + 3] = bytes[i + 3]
    if (bytes[i + 3] === 0) clear = i >> 2
  }
  const find = createFinder(pal)
  const findSolid = createFinder(pal.subarray(0, solid * 4))
  const index = new Uint8Array(w * h)
  let row = new Float32Array((w + 2) * 4)
  let next = new Float32Array((w + 2) * 4)
  const limit = (v: number) => (v > MAX_CARRY ? MAX_CARRY : v < -MAX_CARRY ? -MAX_CARRY : v)
  const hold2 = hold * hold * 4 // 4 个通道的平方和
  let guess = 0

  for (let y = 0; y < h; y++) {
    const dir = y & 1 ? -1 : 1 // 蛇形扫描，避免误差总往同一边堆成纹路
    for (let x = dir > 0 ? 0 : w - 1; x >= 0 && x < w; x += dir) {
      const at = (y * w + x) * 4
      const a = rgba[at + 3]
      if (a === 0 && clear >= 0) {
        index[y * w + x] = clear // 全透明像素保持干净，也不把误差带过去
        continue
      }
      const e = (x + 1) * 4
      const m = a / 255
      const r = rgba[at] * m + limit(row[e])
      const g = rgba[at + 1] * m + limit(row[e + 1])
      const b = rgba[at + 2] * m + limit(row[e + 2])
      const al = a === 255 ? 255 : a + limit(row[e + 3])
      if (a === 255 && guess >= solid) guess = 0 // 不透明像素不能沿用半透明的颜色
      let p = guess * 4
      if ((pal[p] - r) ** 2 + (pal[p + 1] - g) ** 2 + (pal[p + 2] - b) ** 2 + (pal[p + 3] - al) ** 2 > hold2) {
        guess = (a === 255 ? findSolid : find)(r, g, b, al, guess)
        p = guess * 4
      }
      index[y * w + x] = guess
      const fwd = e + dir * 4
      const back = e - dir * 4
      const er = (r - pal[p]) * dither
      const eg = (g - pal[p + 1]) * dither
      const eb = (b - pal[p + 2]) * dither
      const ea = (al - pal[p + 3]) * dither
      row[fwd] += er * 0.4375
      row[fwd + 1] += eg * 0.4375
      row[fwd + 2] += eb * 0.4375
      row[fwd + 3] += ea * 0.4375
      next[back] += er * 0.1875
      next[back + 1] += eg * 0.1875
      next[back + 2] += eb * 0.1875
      next[back + 3] += ea * 0.1875
      next[e] += er * 0.3125
      next[e + 1] += eg * 0.3125
      next[e + 2] += eb * 0.3125
      next[e + 3] += ea * 0.3125
      next[fwd] += er * 0.0625
      next[fwd + 1] += eg * 0.0625
      next[fwd + 2] += eb * 0.0625
      next[fwd + 3] += ea * 0.0625
    }
    const t = row
    row = next
    next = t.fill(0)
  }
  return index
}

/* ---------------- 写 PNG ---------------- */

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length + 12)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  let c = 0xffffffff
  for (let i = 4; i < data.length + 8; i++) c = CRC[(c ^ out[i]) & 255] ^ (c >>> 8)
  view.setUint32(data.length + 8, (c ^ 0xffffffff) >>> 0)
  return out
}

function encodeIndexed(index: Uint8Array, w: number, h: number, rgba: Uint8Array): Uint8Array {
  const k = rgba.length >> 2
  // 半透明的颜色排在前面，tRNS 只需要写到最后一个半透明色
  const order = Array.from({ length: k }, (_, i) => i).sort((x, y) => rgba[x * 4 + 3] - rgba[y * 4 + 3])
  const rank = new Uint8Array(k)
  const plte = new Uint8Array(k * 3)
  const trns: number[] = []
  order.forEach((from, to) => {
    rank[from] = to
    plte.set(rgba.subarray(from * 4, from * 4 + 3), to * 3)
    if (rgba[from * 4 + 3] < 255) trns.push(rgba[from * 4 + 3])
  })

  const depth = k <= 2 ? 1 : k <= 4 ? 2 : k <= 16 ? 4 : 8
  const stride = Math.ceil((w * depth) / 8) + 1
  const raw = new Uint8Array(stride * h) // 每行首字节是滤波类型，索引色用 0（不滤波）最合适
  const per = 8 / depth
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = rank[index[y * w + x]]
      raw[y * stride + 1 + ((x / per) | 0)] |= v << (8 - depth - (x % per) * depth)
    }
  }

  const ihdr = new Uint8Array(13)
  const view = new DataView(ihdr.buffer)
  view.setUint32(0, w)
  view.setUint32(4, h)
  ihdr[8] = depth
  ihdr[9] = 3
  const parts = [
    Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    chunk('IHDR', ihdr),
    chunk('PLTE', plte),
    ...(trns.length ? [chunk('tRNS', Uint8Array.from(trns))] : []),
    chunk('IDAT', zlibSync(raw, { level: 9, mem: 12 })),
    chunk('IEND', new Uint8Array(0)),
  ]
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

/* ---------------- 画质评估 ---------------- */

/**
 * 和原图比的可见误差（0~255，越小越好）。
 *
 * 抖动会让单个像素不准、但一小片的平均色是对的，人眼看到的正是后者。
 * 所以按 4×4 的小块取平均再比，而不是逐像素比。
 */
export function visibleError(a: Uint8Array, b: Uint8Array, w: number, h: number): number {
  const N = 4
  let total = 0
  let blocks = 0
  for (let y = 0; y < h; y += N) {
    for (let x = 0; x < w; x += N) {
      const d = [0, 0, 0, 0]
      let n = 0
      let seen = false
      for (let j = y; j < Math.min(y + N, h); j++) {
        for (let i = x; i < Math.min(x + N, w); i++) {
          const at = (j * w + i) * 4
          const ma = a[at + 3] / 255
          const mb = b[at + 3] / 255
          for (let c = 0; c < 3; c++) d[c] += a[at + c] * ma - b[at + c] * mb
          d[3] += a[at + 3] - b[at + 3]
          if (a[at + 3] > 0) seen = true
          n++
        }
      }
      if (!seen) continue // 整块透明，不参与平均，免得把误差摊薄
      total += (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 + d[3] ** 2) / 4 / (n * n)
      blocks++
    }
  }
  return blocks ? Math.sqrt(total / blocks) : 0
}

/* ---------------- 入口 ---------------- */

export interface Quantized {
  png: Uint8Array
  /** 实际用到的颜色数 */
  colors: number
  /** 可见误差，见 visibleError；无损时为 0 */
  error: number
}

/** 把 RGBA 像素压成调色板 PNG */
export function quantizePng(source: Uint8Array, w: number, h: number, settings: Settings): Quantized {
  // 全透明像素的 RGB 没有意义，清零后颜色更少、压得更小
  const rgba = source.slice()
  for (let i = 0; i < rgba.length; i += 4) if (rgba[i + 3] === 0) rgba[i] = rgba[i + 1] = rgba[i + 2] = 0

  const exact = exactPalette(new Uint32Array(rgba.buffer), settings.colors)
  if (exact) {
    return { png: encodeIndexed(exact.index, w, h, exact.rgba), colors: exact.rgba.length >> 2, error: 0 }
  }

  const bins = histogram(rgba)
  let clear = false
  for (let i = 3; i < rgba.length && !clear; i += 4) clear = rgba[i] === 0
  const { pal, solid } = refine(bins, splitPalette(bins, settings.colors - (clear ? 1 : 0)), 12)
  // 有全透明像素就在末尾留一个全透明的颜色（四个 0）
  const bytes = new Uint8Array(pal.length + (clear ? 4 : 0))
  bytes.set(toBytes(pal))
  const index = mapPixels(rgba, w, h, bytes, solid, settings)

  const shown = new Uint8Array(rgba.length)
  const pal32 = new Uint32Array(bytes.buffer)
  const shown32 = new Uint32Array(shown.buffer)
  for (let i = 0; i < index.length; i++) shown32[i] = pal32[index[i]]
  return {
    png: encodeIndexed(index, w, h, bytes),
    colors: bytes.length >> 2,
    error: visibleError(rgba, shown, w, h),
  }
}
