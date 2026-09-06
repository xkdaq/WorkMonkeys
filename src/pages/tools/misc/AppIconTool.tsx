import { useRef, useState } from 'react'
import { Download, Image as ImageIcon, Upload } from 'lucide-react'
import ToolShell from '../../../components/ToolShell'
import { Alert, Button, Field, Input, Panel, Toolbar, cx, downloadBlob } from '../../../components/ui'
import { PLATFORMS, buildIcons, hasAlpha, packZip, planFor } from '../../../lib/appicon'
import type { PlatformId } from '../../../lib/appicon'

interface Loaded {
  bitmap: ImageBitmap
  url: string
  name: string
  w: number
  h: number
  alpha: boolean
}

export default function AppIconTool() {
  const [img, setImg] = useState<Loaded | null>(null)
  const [platforms, setPlatforms] = useState<Set<PlatformId>>(new Set(['ios', 'android']))
  const [background, setBackground] = useState('#ffffff')
  const [androidRound, setAndroidRound] = useState(true)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [err, setErr] = useState('')
  const [dragging, setDragging] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const plan = planFor({ platforms, background, androidRound })
  const totalFiles = plan.reduce((n, p) => n + p.count, 0)

  async function load(file: File) {
    setErr('')
    try {
      const bitmap = await createImageBitmap(file)
      if (img) URL.revokeObjectURL(img.url)
      setImg({
        bitmap,
        url: URL.createObjectURL(file),
        name: file.name,
        w: bitmap.width,
        h: bitmap.height,
        alpha: hasAlpha(bitmap, bitmap.width, bitmap.height),
      })
    } catch (e) {
      setErr(`读不了这张图：${e instanceof Error ? e.message : String(e)}`)
    }
  }

  function toggle(id: PlatformId) {
    setPlatforms((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function generate() {
    if (!img || platforms.size === 0) return
    setBusy(true)
    setErr('')
    setProgress({ done: 0, total: 0 })
    try {
      const { files } = await buildIcons(
        img.bitmap,
        img.w,
        img.h,
        { platforms, background, androidRound },
        setProgress,
      )
      downloadBlob(`appicons-${img.name.replace(/\.[^.]+$/, '')}.zip`, packZip(files))
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const sizeWarn = img && (img.w !== img.h || img.w < 1024)

  return (
    <ToolShell
      title="App 图标生成"
      desc="传一张 1024×1024 的图，一次导出 iOS / Android / macOS / watchOS / Web 各平台的标准尺寸，打包成 zip。"
    >
      <Panel title="源图">
        <label
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            const f = e.dataTransfer.files?.[0]
            if (f) void load(f)
          }}
          className={cx(
            'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed py-10 text-sm transition-colors',
            dragging ? 'border-brand bg-brand/5 text-brand' : 'border-line text-muted hover:border-brand/60',
          )}
        >
          <Upload size={22} />
          点击选择，或把图片拖进来
          <span className="text-xs opacity-70">建议 1024×1024 的 PNG</span>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void load(f)
              e.target.value = ''
            }}
          />
        </label>

        {img && (
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <img
              src={img.url}
              alt="源图预览"
              className="h-24 w-24 rounded-xl border border-line object-cover"
            />
            <div className="flex flex-col gap-1 text-xs">
              <span className="font-mono">{img.name}</span>
              <span className="text-muted">
                {img.w} × {img.h} · {img.alpha ? '含透明通道' : '不含透明通道'}
              </span>
            </div>
          </div>
        )}
      </Panel>

      {err && <Alert>{err}</Alert>}

      {sizeWarn && (
        <Alert kind="warn">
          {img.w !== img.h
            ? `源图不是正方形（${img.w}×${img.h}），会被拉伸成方形，建议先裁成 1:1。`
            : `源图只有 ${img.w}×${img.h}，放大到 1024 会糊，建议用 1024×1024 的原图。`}
        </Alert>
      )}

      {img?.alpha && platforms.has('ios') && (
        <Alert kind="warn">
          源图有透明通道，而 App Store 不接受带 alpha 的图标（会在审核时被打回）。生成 iOS / macOS /
          watchOS 图标时会自动铺上下面选的底色，Android 与 Web 保留透明。
        </Alert>
      )}

      <Panel title="平台">
        <div className="grid gap-2 sm:grid-cols-2">
          {PLATFORMS.map((p) => (
            <label
              key={p.id}
              className={cx(
                'flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 transition-colors',
                platforms.has(p.id) ? 'border-brand/60 bg-brand/5' : 'border-line hover:border-brand/40',
              )}
            >
              <input
                type="checkbox"
                checked={platforms.has(p.id)}
                onChange={() => toggle(p.id)}
                className="mt-0.5"
              />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm font-medium">{p.name}</span>
                <span className="text-xs text-muted">{p.hint}</span>
              </span>
            </label>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-end gap-4 border-t border-line pt-3">
          <Field label="不透明底色（iOS / macOS / watchOS）">
            <div className="flex gap-2">
              <input
                type="color"
                value={background}
                onChange={(e) => setBackground(e.target.value)}
                className="h-9 w-12 cursor-pointer rounded-lg border border-line bg-surface"
              />
              <Input value={background} onChange={(e) => setBackground(e.target.value)} className="w-28 font-mono" />
            </div>
          </Field>
          <label className="flex h-9 cursor-pointer items-center gap-2 text-xs text-muted select-none">
            <input type="checkbox" checked={androidRound} onChange={(e) => setAndroidRound(e.target.checked)} />
            Android 额外生成圆形 ic_launcher_round
          </label>
        </div>
      </Panel>

      {plan.length > 0 && (
        <Panel title={`将生成 ${totalFiles} 个文件`} bodyClassName="p-0">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-2 text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">平台</th>
                <th className="px-3 py-2 font-medium">文件数</th>
                <th className="px-3 py-2 font-medium">尺寸（px）</th>
              </tr>
            </thead>
            <tbody>
              {plan.map((p) => (
                <tr key={p.platform} className="border-t border-line align-top">
                  <td className="px-3 py-1.5 whitespace-nowrap">
                    {PLATFORMS.find((x) => x.id === p.platform)?.name}
                  </td>
                  <td className="px-3 py-1.5 tabular-nums">{p.count}</td>
                  <td className="px-3 py-1.5 font-mono break-all text-muted">{p.sizes.join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      <Toolbar>
        <Button variant="primary" onClick={generate} disabled={!img || platforms.size === 0 || busy}>
          {busy ? <ImageIcon size={15} /> : <Download size={15} />}
          {busy ? `生成中 ${progress.done}/${progress.total}` : '生成并下载 zip'}
        </Button>
        {!img && <span className="text-xs text-muted">先选一张图</span>}
        {img && platforms.size === 0 && <span className="text-xs text-warn">至少勾一个平台</span>}
      </Toolbar>

      <p className="text-xs leading-relaxed text-muted">
        缩放在本机用 Canvas 完成，图片不会上传。大幅缩小时采用逐级减半降采样，比一步到位更清晰。
        iOS 与 macOS 的 <code className="font-mono">AppIcon.appiconset</code> 附带 Contents.json，
        可以直接拖进 Xcode 的 Assets；Android 的 mipmap-* 目录可直接覆盖到 res 下。
      </p>
    </ToolShell>
  )
}
