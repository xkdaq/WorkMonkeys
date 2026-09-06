import { zipSync } from 'fflate'

/**
 * App 图标尺寸表与生成逻辑。
 *
 * 全部在浏览器里用 Canvas 缩放、fflate 打包，图片不会离开本机。
 */

export type PlatformId = 'ios' | 'android' | 'macos' | 'watchos' | 'web'

export interface Platform {
  id: PlatformId
  name: string
  hint: string
  /** iOS 系图标不允许 alpha 通道，带透明的图会被 App Store 拒，需要先铺底色 */
  opaque: boolean
}

export const PLATFORMS: Platform[] = [
  { id: 'ios', name: 'iOS（iPhone + iPad）', hint: 'AppIcon.appiconset，含 Contents.json', opaque: true },
  { id: 'android', name: 'Android', hint: 'mipmap-*/ic_launcher.png + Play 商店图', opaque: false },
  { id: 'macos', name: 'macOS', hint: 'Mac 的 AppIcon.appiconset', opaque: true },
  { id: 'watchos', name: 'watchOS', hint: 'Watch 的 AppIcon.appiconset', opaque: true },
  { id: 'web', name: 'Web / PWA', hint: 'favicon、apple-touch-icon、manifest', opaque: false },
]

interface IconSpec {
  /** zip 内的相对路径 */
  path: string
  /** 输出边长（像素） */
  px: number
  /** 是否裁成圆形（Android 圆形图标用） */
  round?: boolean
}

/** asset catalog 的一条记录 */
interface CatalogEntry {
  idiom: string
  size: string
  scale: string
  px: number
}

function entry(idiom: string, pt: number, scale: number): CatalogEntry {
  const px = Math.round(pt * scale)
  return { idiom, size: `${pt}x${pt}`, scale: `${scale}x`, px }
}

const IOS_ENTRIES: CatalogEntry[] = [
  entry('iphone', 20, 2), entry('iphone', 20, 3),
  entry('iphone', 29, 2), entry('iphone', 29, 3),
  entry('iphone', 40, 2), entry('iphone', 40, 3),
  entry('iphone', 60, 2), entry('iphone', 60, 3),
  entry('ipad', 20, 1), entry('ipad', 20, 2),
  entry('ipad', 29, 1), entry('ipad', 29, 2),
  entry('ipad', 40, 1), entry('ipad', 40, 2),
  entry('ipad', 76, 1), entry('ipad', 76, 2),
  { idiom: 'ipad', size: '83.5x83.5', scale: '2x', px: 167 },
  { idiom: 'ios-marketing', size: '1024x1024', scale: '1x', px: 1024 },
]

const MACOS_ENTRIES: CatalogEntry[] = [
  entry('mac', 16, 1), entry('mac', 16, 2),
  entry('mac', 32, 1), entry('mac', 32, 2),
  entry('mac', 128, 1), entry('mac', 128, 2),
  entry('mac', 256, 1), entry('mac', 256, 2),
  entry('mac', 512, 1), entry('mac', 512, 2),
]

const WATCHOS_ENTRIES: CatalogEntry[] = [
  { idiom: 'watch', size: '22x22', scale: '2x', px: 44 },
  { idiom: 'watch', size: '24x24', scale: '2x', px: 48 },
  { idiom: 'watch', size: '27.5x27.5', scale: '2x', px: 55 },
  { idiom: 'watch', size: '29x29', scale: '2x', px: 58 },
  { idiom: 'watch', size: '29x29', scale: '3x', px: 87 },
  { idiom: 'watch', size: '30x30', scale: '2x', px: 60 },
  { idiom: 'watch', size: '32x32', scale: '2x', px: 64 },
  { idiom: 'watch', size: '33x33', scale: '2x', px: 66 },
  { idiom: 'watch', size: '40x40', scale: '2x', px: 80 },
  { idiom: 'watch', size: '44x44', scale: '2x', px: 88 },
  { idiom: 'watch', size: '46x46', scale: '2x', px: 92 },
  { idiom: 'watch', size: '50x50', scale: '2x', px: 100 },
  { idiom: 'watch', size: '51x51', scale: '2x', px: 102 },
  { idiom: 'watch', size: '54x54', scale: '2x', px: 108 },
  { idiom: 'watch', size: '86x86', scale: '2x', px: 172 },
  { idiom: 'watch', size: '98x98', scale: '2x', px: 196 },
  { idiom: 'watch', size: '108x108', scale: '2x', px: 216 },
  { idiom: 'watch', size: '117x117', scale: '2x', px: 234 },
  { idiom: 'watch', size: '129x129', scale: '2x', px: 258 },
  { idiom: 'watch-marketing', size: '1024x1024', scale: '1x', px: 1024 },
]

const ANDROID_DENSITIES: Array<[string, number]> = [
  ['mdpi', 48],
  ['hdpi', 72],
  ['xhdpi', 96],
  ['xxhdpi', 144],
  ['xxxhdpi', 192],
]

const WEB_ICONS: Array<[string, number]> = [
  ['favicon-16x16.png', 16],
  ['favicon-32x32.png', 32],
  ['favicon-48x48.png', 48],
  ['apple-touch-icon.png', 180],
  ['android-chrome-192x192.png', 192],
  ['android-chrome-512x512.png', 512],
]

function catalogFile(entries: CatalogEntry[], prefix: string) {
  return JSON.stringify(
    {
      images: entries.map((e) => ({
        idiom: e.idiom,
        size: e.size,
        scale: e.scale,
        filename: `${prefix}-${e.px}.png`,
      })),
      info: { version: 1, author: 'WorkMonkeys' },
    },
    null,
    2,
  )
}

export interface BuildOptions {
  platforms: Set<PlatformId>
  /** iOS 系图标铺的底色，用于消掉 alpha 通道 */
  background: string
  /** Android 额外生成一份圆形 ic_launcher_round */
  androidRound: boolean
}

export interface PlanItem {
  platform: PlatformId
  /** 该平台产出的文件数（含 Contents.json 等文本文件） */
  count: number
  /** 用于界面展示的尺寸摘要 */
  sizes: number[]
}

/** 只算清单不真正渲染，用于勾选后即时预览产出规模 */
export function planFor(opts: BuildOptions): PlanItem[] {
  const out: PlanItem[] = []
  if (opts.platforms.has('ios')) {
    out.push({ platform: 'ios', count: IOS_ENTRIES.length + 1, sizes: uniqPx(IOS_ENTRIES) })
  }
  if (opts.platforms.has('android')) {
    const n = ANDROID_DENSITIES.length * (opts.androidRound ? 2 : 1) + 1
    out.push({ platform: 'android', count: n, sizes: ANDROID_DENSITIES.map(([, px]) => px).concat(512) })
  }
  if (opts.platforms.has('macos')) {
    out.push({ platform: 'macos', count: MACOS_ENTRIES.length + 1, sizes: uniqPx(MACOS_ENTRIES) })
  }
  if (opts.platforms.has('watchos')) {
    out.push({ platform: 'watchos', count: WATCHOS_ENTRIES.length + 1, sizes: uniqPx(WATCHOS_ENTRIES) })
  }
  if (opts.platforms.has('web')) {
    out.push({ platform: 'web', count: WEB_ICONS.length + 1, sizes: WEB_ICONS.map(([, px]) => px) })
  }
  return out
}

function uniqPx(entries: CatalogEntry[]) {
  return [...new Set(entries.map((e) => e.px))].sort((a, b) => a - b)
}

/* ---------------- 渲染 ---------------- */

/**
 * 逐步减半地缩小，避免一步到位的降采样产生锯齿。
 * 浏览器的 drawImage 在缩放比很大时质量明显变差，分步能好很多。
 */
function drawScaled(
  source: CanvasImageSource,
  sw: number,
  sh: number,
  target: number,
  opaque: boolean,
  background: string,
  round: boolean,
): HTMLCanvasElement {
  let curW = sw
  let curH = sh
  let cur: CanvasImageSource = source

  while (curW / 2 >= target && curH / 2 >= target) {
    const half = document.createElement('canvas')
    half.width = Math.max(1, Math.floor(curW / 2))
    half.height = Math.max(1, Math.floor(curH / 2))
    const hctx = half.getContext('2d')!
    hctx.imageSmoothingEnabled = true
    hctx.imageSmoothingQuality = 'high'
    hctx.drawImage(cur, 0, 0, half.width, half.height)
    cur = half
    curW = half.width
    curH = half.height
  }

  const canvas = document.createElement('canvas')
  canvas.width = target
  canvas.height = target
  const ctx = canvas.getContext('2d')!

  if (opaque) {
    ctx.fillStyle = background
    ctx.fillRect(0, 0, target, target)
  }
  if (round) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(target / 2, target / 2, target / 2, 0, Math.PI * 2)
    ctx.closePath()
    ctx.clip()
  }
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(cur, 0, 0, target, target)
  if (round) ctx.restore()

  return canvas
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('导出 PNG 失败'))
        return
      }
      blob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)), reject)
    }, 'image/png')
  })
}

const MANIFEST = JSON.stringify(
  {
    name: 'Your App',
    short_name: 'App',
    icons: [
      { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    theme_color: '#ffffff',
    background_color: '#ffffff',
    display: 'standalone',
  },
  null,
  2,
)

const WEB_SNIPPET = `<!-- 放进 <head> -->
<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
`

/** 收集要生成的所有条目，供渲染循环使用 */
function specsFor(opts: BuildOptions): { specs: IconSpec[]; texts: Array<[string, string]> } {
  const specs: IconSpec[] = []
  const texts: Array<[string, string]> = []

  if (opts.platforms.has('ios')) {
    for (const px of uniqPx(IOS_ENTRIES)) specs.push({ path: `ios/AppIcon.appiconset/icon-${px}.png`, px })
    texts.push(['ios/AppIcon.appiconset/Contents.json', catalogFile(IOS_ENTRIES, 'icon')])
  }
  if (opts.platforms.has('android')) {
    for (const [dpi, px] of ANDROID_DENSITIES) {
      specs.push({ path: `android/mipmap-${dpi}/ic_launcher.png`, px })
      if (opts.androidRound) {
        specs.push({ path: `android/mipmap-${dpi}/ic_launcher_round.png`, px, round: true })
      }
    }
    specs.push({ path: 'android/playstore.png', px: 512 })
  }
  if (opts.platforms.has('macos')) {
    for (const px of uniqPx(MACOS_ENTRIES)) specs.push({ path: `macos/AppIcon.appiconset/icon-${px}.png`, px })
    texts.push(['macos/AppIcon.appiconset/Contents.json', catalogFile(MACOS_ENTRIES, 'icon')])
  }
  if (opts.platforms.has('watchos')) {
    for (const px of uniqPx(WATCHOS_ENTRIES)) specs.push({ path: `watchos/AppIcon.appiconset/icon-${px}.png`, px })
    texts.push(['watchos/AppIcon.appiconset/Contents.json', catalogFile(WATCHOS_ENTRIES, 'icon')])
  }
  if (opts.platforms.has('web')) {
    for (const [name, px] of WEB_ICONS) specs.push({ path: `web/${name}`, px })
    texts.push(['web/site.webmanifest', MANIFEST])
    texts.push(['web/head-snippet.html', WEB_SNIPPET])
  }
  return { specs, texts }
}

/** 各平台是否需要不透明底 */
function isOpaque(path: string): boolean {
  return path.startsWith('ios/') || path.startsWith('macos/') || path.startsWith('watchos/')
}

export interface BuildProgress {
  done: number
  total: number
}

export async function buildIcons(
  image: CanvasImageSource,
  sw: number,
  sh: number,
  opts: BuildOptions,
  onProgress?: (p: BuildProgress) => void,
): Promise<{ files: Record<string, Uint8Array>; count: number }> {
  const { specs, texts } = specsFor(opts)
  const files: Record<string, Uint8Array> = {}
  const enc = new TextEncoder()

  let done = 0
  const total = specs.length + texts.length

  for (const spec of specs) {
    const canvas = drawScaled(image, sw, sh, spec.px, isOpaque(spec.path), opts.background, Boolean(spec.round))
    files[spec.path] = await canvasToPng(canvas)
    done++
    onProgress?.({ done, total })
    // 偶尔让出主线程刷新进度即可；让得太频繁反而拖慢（后台标签页里 setTimeout 会被节流到 1s）
    if (done % 16 === 0) await new Promise((r) => setTimeout(r, 0))
  }

  for (const [path, content] of texts) {
    files[path] = enc.encode(content)
    done++
    onProgress?.({ done, total })
  }

  return { files, count: total }
}

/** 检测图片是否含有半透明像素，iOS 图标必须处理掉 */
export function hasAlpha(image: CanvasImageSource, sw: number, sh: number): boolean {
  const size = Math.min(256, sw, sh)
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(image, 0, 0, size, size)
  const data = ctx.getImageData(0, 0, size, size).data
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 255) return true
  }
  return false
}

/** 打成 zip。level 6 对 PNG 这种已压缩数据够用，再高只是白烧 CPU。 */
export function packZip(files: Record<string, Uint8Array>): Blob {
  const zipped = zipSync(files, { level: 6 })
  return new Blob([zipped as BlobPart], { type: 'application/zip' })
}
