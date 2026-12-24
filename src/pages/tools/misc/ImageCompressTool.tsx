import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, FolderOpen, Upload } from 'lucide-react'
import ToolShell from '../../../components/ToolShell'
import {
  Alert,
  Button,
  ClearButton,
  Panel,
  Segmented,
  Toolbar,
  cx,
  downloadBlob,
} from '../../../components/ui'
import { ERROR_WARN } from '../../../lib/image-compress'
import type { PresetId } from '../../../lib/image-compress'
import { formatSize, pickFromDrop, pickFromInput, runBatch, skipByName, zipImages } from '../../../lib/image-batch'
import type { Picked } from '../../../lib/image-batch'
import type { JobResult } from '../../../lib/image-compress.worker'

interface Options {
  preset: PresetId
  force: boolean
  keepIcons: boolean
}

interface Item extends Picked {
  id: number
  url: string
  /** 压缩结果的预览地址 */
  outUrl: string
  result: JobResult | null
}

const PRESET_OPTIONS: Array<{ value: PresetId; label: string }> = [
  { value: 'high', label: '高画质' },
  { value: 'normal', label: '推荐' },
  { value: 'small', label: '更小' },
]

type Zoom = 'fit' | '1' | '2'

const CHECKER = {
  backgroundImage: 'conic-gradient(var(--border) 25%, transparent 0 50%, var(--border) 0 75%, transparent 0)',
  backgroundSize: '16px 16px',
}

const percent = (from: number, to: number) => `${Math.round((1 - to / from) * 100)}%`

function statusOf(item: Item): { text: string; tone: string } {
  const r = item.result
  if (!r) return { text: '处理中…', tone: 'text-muted' }
  switch (r.type) {
    case 'done':
      return r.error > ERROR_WARN
        ? { text: '已压缩，画质要看一眼', tone: 'text-warn' }
        : { text: r.error === 0 && r.colors > 0 ? '已压缩，无损' : '已压缩', tone: 'text-ok' }
    case 'keep':
      return { text: '压不小，保留原图', tone: 'text-muted' }
    case 'skip':
      return { text: `跳过：${r.note}`, tone: 'text-muted' }
    case 'fail':
      return { text: r.note, tone: 'text-err' }
  }
}

/** 原图与压缩后叠在一起，左右拖动分界线对比 */
function Compare({ item, blob }: { item: Item; blob: Blob }) {
  const [split, setSplit] = useState(50)
  const [zoom, setZoom] = useState<Zoom>('fit')
  const [natural, setNatural] = useState(0)

  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' && e.buttons === 0) return
    const box = e.currentTarget.getBoundingClientRect()
    setSplit(Math.min(100, Math.max(0, ((e.clientX - box.left) / box.width) * 100)))
  }

  // 「适应」最多显示到原始大小，小图标不会被放大糊掉
  const width = zoom === 'fit' ? undefined : natural * Number(zoom)
  const img = cx('block select-none', zoom === 'fit' ? 'max-h-[420px] max-w-full' : 'max-w-none')
  const style = { width, imageRendering: zoom === '2' ? ('pixelated' as const) : undefined }

  return (
    <Panel
      title={<span className="font-mono text-xs break-all">{item.path}</span>}
      actions={
        <Segmented
          value={zoom}
          onChange={setZoom}
          options={[
            { value: 'fit', label: '适应' },
            { value: '1', label: '100%' },
            { value: '2', label: '200%' },
          ]}
        />
      }
    >
      <div className="max-h-[440px] overflow-auto rounded-lg border border-line bg-surface-2">
        <div className="flex min-w-full justify-center" style={{ width: width ? 'max-content' : undefined }}>
          <div className="relative cursor-ew-resize touch-pan-y" style={CHECKER} onPointerMove={move} onPointerDown={move}>
            <img
              src={item.url}
              alt="原图"
              draggable={false}
              className={img}
              style={style}
              onLoad={(e) => setNatural(e.currentTarget.naturalWidth)}
            />
            {/* 底色要不透明，否则透明图会透出下面的原图 */}
            <div className="absolute inset-0 bg-surface-2" style={{ ...CHECKER, clipPath: `inset(0 0 0 ${split}%)` }}>
              <img
                src={item.outUrl}
                alt="压缩后"
                draggable={false}
                className="block h-full w-full select-none"
                style={{ imageRendering: style.imageRendering }}
              />
            </div>
            <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-brand" style={{ left: `${split}%` }} />
          </div>
        </div>
      </div>
      <div className="mt-2 flex items-center gap-3 text-xs text-muted">
        <span className="shrink-0">原图 {formatSize(item.file.size)}</span>
        <input
          type="range"
          min={0}
          max={100}
          value={split}
          onChange={(e) => setSplit(Number(e.target.value))}
          aria-label="对比分界线"
          className="min-w-0 flex-1 accent-brand"
        />
        <span className="shrink-0">压缩后 {formatSize(blob.size)}</span>
      </div>
    </Panel>
  )
}

export default function ImageCompressTool() {
  const [items, setItems] = useState<Item[]>([])
  const [opts, setOpts] = useState<Options>({ preset: 'normal', force: false, keepIcons: true })
  const [picked, setPicked] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const [err, setErr] = useState('')
  const nextId = useRef(1)
  const cancels = useRef(new Set<() => void>())
  const urls = useRef(new Set<string>())
  // 读文件夹、压缩都是异步的，回调触发时那次渲染的 items / opts 可能早就过期了，
  // 所以改动一律从这里读最新值，再同步到 state 去显示
  const live = useRef({ items, opts })

  function commit(next: Item[]) {
    live.current.items = next
    setItems(next)
  }

  function makeUrl(blob: Blob) {
    const url = URL.createObjectURL(blob)
    urls.current.add(url)
    return url
  }

  function dropUrl(url: string) {
    URL.revokeObjectURL(url)
    urls.current.delete(url)
  }

  function stop() {
    for (const cancel of cancels.current) cancel()
    cancels.current.clear()
  }

  useEffect(() => {
    const running = cancels.current
    const made = urls.current
    return () => {
      for (const cancel of running) cancel()
      for (const u of made) URL.revokeObjectURL(u)
    }
  }, [])

  /** 先按文件名筛掉不该压的，剩下的交给 Worker */
  function process(list: Item[]): Item[] {
    const { preset, force, keepIcons } = live.current.opts
    const next = list.map((it) => {
      const note = skipByName(it.path, keepIcons)
      if (it.outUrl) dropUrl(it.outUrl)
      return { ...it, outUrl: '', result: note ? ({ type: 'skip', note } as const) : null }
    })
    const jobs = next
      .filter((it) => !it.result)
      .map((it) => ({ id: it.id, file: it.file, preset, force }))
    if (jobs.length > 0) {
      cancels.current.add(
        runBatch(jobs, ({ id, ...result }) => {
          const outUrl = result.type === 'done' ? makeUrl(result.blob) : ''
          commit(live.current.items.map((it) => (it.id === id ? { ...it, outUrl, result } : it)))
        }),
      )
    }
    return next
  }

  function add(files: Picked[]) {
    setErr('')
    if (files.length === 0) {
      setErr('没有找到 PNG / JPG / WebP 图片')
      return
    }
    const taken = new Set(live.current.items.map((it) => it.path))
    const fresh = files.map(({ path, file }) => {
      // 分两次选了同名文件时改个名，免得打包时互相覆盖
      let name = path
      for (let n = 2; taken.has(name); n++) name = path.replace(/(\.[^./]+)$/, ` (${n})$1`)
      taken.add(name)
      return { id: nextId.current++, path: name, file, url: makeUrl(file), outUrl: '', result: null }
    })
    commit([...live.current.items, ...process(fresh)])
  }

  /** 改了选项就全部重来 */
  function restart(change: Partial<Options>) {
    const next = { ...live.current.opts, ...change }
    live.current.opts = next
    setOpts(next)
    stop()
    commit(process(live.current.items))
  }

  function clear() {
    stop()
    for (const u of urls.current) dropUrl(u)
    commit([])
    setPicked(null)
    setErr('')
  }

  const sum = useMemo(() => {
    let waiting = 0
    let from = 0
    let to = 0
    let warn = 0
    let done = 0
    for (const it of items) {
      if (!it.result) waiting++
      if (it.result?.type !== 'done') continue
      from += it.file.size
      to += it.result.blob.size
      if (it.result.error > ERROR_WARN) warn++
      done++
    }
    return { waiting, from, to, warn, done }
  }, [items])

  // 没点选时，等全部压完后默认看省得最多的那张，进来就能看到效果
  const shown = useMemo(() => {
    const saved = (it: Item) => (it.result?.type === 'done' ? it.file.size - it.result.blob.size : 0)
    const chosen = items.find((it) => it.id === picked && it.result?.type === 'done')
    if (chosen || sum.waiting > 0) return chosen
    return items.reduce<Item | undefined>((a, b) => (saved(b) > (a ? saved(a) : 0) ? b : a), undefined)
  }, [items, picked, sum.waiting])

  async function download() {
    // 没压的（跳过、压不小、失败）放原图，不然拿解压出来的文件夹去替换会丢图
    const files = items.map(({ path, file, result }) => ({ path, blob: result?.type === 'done' ? result.blob : file }))
    if (files.length === 1) {
      const { path, blob } = files[0]
      downloadBlob(path.split('/').pop() ?? path, blob)
      return
    }
    try {
      downloadBlob('images-compressed.zip', await zipImages(files))
    } catch (e) {
      setErr(`打包失败：${e instanceof Error ? e.message : String(e)}`)
    }
  }

  return (
    <ToolShell
      title="图片压缩"
      desc="批量压缩 PNG / JPG / WebP，效果接近 TinyPNG。全部在本机浏览器里完成，不上传，也没有张数限制。"
    >
      <Panel title="图片">
        <label
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            pickFromDrop(e.dataTransfer).then(add, () => setErr('读取拖入的文件失败，请改用按钮选择'))
          }}
          className={cx(
            'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 text-center text-sm transition-colors',
            items.length > 0 ? 'py-5' : 'py-10',
            dragging ? 'border-brand bg-brand/5 text-brand' : 'border-line text-muted hover:border-brand/60',
          )}
        >
          <Upload size={22} />
          点击选择图片，或把图片、整个文件夹拖进来
          <span className="text-xs opacity-70">可以直接拖 Android 的 res 目录，下载的 zip 会保留目录结构</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) add(pickFromInput(e.target.files))
              e.target.value = ''
            }}
          />
        </label>

        <div className="mt-3 flex flex-wrap items-end gap-4">
          {/* 不用 Field：它是 label，点到文字会触发里面第一个按钮，这里会导致全部重压 */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted">画质</span>
            <Segmented
              value={opts.preset}
              onChange={(v) => v !== opts.preset && restart({ preset: v })}
              options={PRESET_OPTIONS}
            />
          </div>
          <label className="flex h-9 cursor-pointer items-center gap-2 text-xs text-muted select-none">
            <input type="checkbox" checked={!opts.force} onChange={(e) => restart({ force: !e.target.checked })} />
            跳过已经压过的
          </label>
          <label className="flex h-9 cursor-pointer items-center gap-2 text-xs text-muted select-none">
            <input type="checkbox" checked={opts.keepIcons} onChange={(e) => restart({ keepIcons: e.target.checked })} />
            跳过应用图标 ic_launcher
          </label>
          <label className="ml-auto inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-surface-2 px-3.5 text-sm font-medium select-none hover:border-brand/60">
            <FolderOpen size={15} />
            选择文件夹
            <input
              type="file"
              hidden
              // React 的类型里还没有这个属性，但各浏览器都支持
              {...{ webkitdirectory: '' }}
              onChange={(e) => {
                if (e.target.files) add(pickFromInput(e.target.files))
                e.target.value = ''
              }}
            />
          </label>
        </div>
      </Panel>

      {err && <Alert>{err}</Alert>}

      {items.length > 0 && (
        <Toolbar className="items-center justify-between">
          <div className="text-sm">
            {sum.waiting > 0 ? (
              <span className="text-muted tabular-nums">
                处理中 {items.length - sum.waiting}/{items.length}
              </span>
            ) : sum.done > 0 ? (
              <span className="tabular-nums">
                {sum.done} 张，{formatSize(sum.from)} → <b>{formatSize(sum.to)}</b>
                <span className="text-ok">，省了 {percent(sum.from, sum.to)}</span>
                {items.length > sum.done && (
                  <span className="text-muted">；另外 {items.length - sum.done} 张没压，zip 里放原图</span>
                )}
              </span>
            ) : (
              <span className="text-muted">没有需要压缩的图</span>
            )}
          </div>
          <div className="flex gap-2">
            <ClearButton onClick={clear} />
            <Button variant="primary" onClick={() => void download()} disabled={sum.done === 0 || sum.waiting > 0}>
              <Download size={15} />
              {items.length > 1 ? '下载 zip' : '下载'}
            </Button>
          </div>
        </Toolbar>
      )}

      {sum.warn > 0 && sum.waiting === 0 && (
        <Alert kind="warn">
          {`有 ${sum.warn} 张颜色特别丰富，256 色放不下，压完和原图差别偏大。点开看一眼，不满意就换「高画质」，还不行说明这几张不适合用 PNG，建议转成 WebP。`}
        </Alert>
      )}

      {shown?.result?.type === 'done' && <Compare key={shown.id} item={shown} blob={shown.result.blob} />}

      {items.length > 0 && (
        <Panel title={`共 ${items.length} 张`} bodyClassName="p-0">
          <ul className="max-h-[560px] overflow-y-auto">
            {items.map((it) => {
              const s = statusOf(it)
              const r = it.result
              const done = r?.type === 'done'
              return (
                <li
                  key={it.id}
                  className={cx(
                    'flex items-center gap-3 border-t border-line px-3 py-2 first:border-t-0',
                    shown?.id === it.id && 'bg-brand/5',
                  )}
                >
                  <button
                    type="button"
                    disabled={!done}
                    onClick={() => setPicked(it.id)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left disabled:cursor-default"
                  >
                    <img
                      src={it.url}
                      alt=""
                      loading="lazy"
                      className="h-10 w-10 shrink-0 rounded-md border border-line bg-surface-2 object-contain"
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate font-mono text-xs" title={it.path}>
                        {it.path}
                      </span>
                      <span className={cx('text-xs', s.tone)}>{s.text}</span>
                    </span>
                    <span className="shrink-0 text-right text-xs tabular-nums">
                      <span className="block text-muted">{formatSize(it.file.size)}</span>
                      {done && (
                        <span className="block">
                          {formatSize(r.blob.size)} <span className="text-ok">-{percent(it.file.size, r.blob.size)}</span>
                        </span>
                      )}
                    </span>
                  </button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={!done}
                    title="下载这一张"
                    aria-label={`下载 ${it.path}`}
                    onClick={() => done && downloadBlob(it.path.split('/').pop() ?? it.path, r.blob)}
                  >
                    <Download size={14} />
                  </Button>
                </li>
              )
            })}
          </ul>
        </Panel>
      )}

      <p className="text-xs leading-relaxed text-muted">
        PNG 会转成最多 256 色的调色板 PNG，尺寸、格式和透明度不变；JPG / WebP 用浏览器自带的编码器重新压。
        压完不比原图小的会保留原图。.9 图和动图不处理。
        <br />
        zip 里是选中的全部图片，不含 xml 等其他文件。覆盖回项目时请合并文件夹，不要整个替换。
      </p>
    </ToolShell>
  )
}
