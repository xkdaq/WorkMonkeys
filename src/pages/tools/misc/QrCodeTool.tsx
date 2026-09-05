import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import jsQR from 'jsqr'
import { Download, Upload } from 'lucide-react'
import ToolShell from '../../../components/ToolShell'
import {
  Alert,
  Button,
  ClearButton,
  CopyButton,
  Field,
  Input,
  Panel,
  Segmented,
  Select,
  TextArea,
  Toolbar,
} from '../../../components/ui'
import { errText } from '../../../lib/codec'

type Level = 'L' | 'M' | 'Q' | 'H'

export default function QrCodeTool() {
  const [tab, setTab] = useState<'make' | 'read'>('make')

  /* 生成 */
  const [text, setText] = useState('https://')
  const [size, setSize] = useState(320)
  const [level, setLevel] = useState<Level>('M')
  const [dark, setDark] = useState('#000000')
  const [light, setLight] = useState('#ffffff')
  const [margin, setMargin] = useState(2)
  const [genErr, setGenErr] = useState('')
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || tab !== 'make') return
    if (!text) {
      const ctx = canvas.getContext('2d')
      ctx?.clearRect(0, 0, canvas.width, canvas.height)
      setGenErr('')
      return
    }
    QRCode.toCanvas(canvas, text, {
      width: size,
      margin,
      errorCorrectionLevel: level,
      color: { dark, light },
    })
      .then(() => setGenErr(''))
      .catch((e: unknown) => setGenErr(errText(e)))
  }, [text, size, level, dark, light, margin, tab])

  function downloadPng() {
    const canvas = canvasRef.current
    if (!canvas) return
    const a = document.createElement('a')
    a.href = canvas.toDataURL('image/png')
    a.download = 'qrcode.png'
    a.click()
  }

  /* 识别 */
  const [readResult, setReadResult] = useState('')
  const [readErr, setReadErr] = useState('')
  const [preview, setPreview] = useState('')

  async function decodeFile(file: File) {
    setReadErr('')
    setReadResult('')
    const url = URL.createObjectURL(file)
    setPreview(url)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      const ctx = c.getContext('2d')
      if (!ctx) throw new Error('无法创建画布上下文')
      ctx.drawImage(img, 0, 0)
      const data = ctx.getImageData(0, 0, c.width, c.height)
      const code = jsQR(data.data, data.width, data.height, { inversionAttempts: 'attemptBoth' })
      if (!code) throw new Error('没识别出二维码：换一张更清晰、边缘留白更多的图试试')
      setReadResult(code.data)
    } catch (e) {
      setReadErr(errText(e))
    }
  }

  return (
    <ToolShell title="二维码生成 / 识别" desc="生成可下载的 PNG 二维码；也能上传截图反解出里面的内容。">
      <Toolbar>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'make', label: '生成' },
            { value: 'read', label: '识别' },
          ]}
        />
      </Toolbar>

      {tab === 'make' ? (
        <div className="grid gap-3 lg:grid-cols-[1fr_auto]">
          <div className="flex flex-col gap-3">
            <Panel title="内容" actions={<ClearButton onClick={() => setText('')} />} bodyClassName="p-0">
              <TextArea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="网址、文本、WIFI 配置…"
                className="min-h-[150px] rounded-none border-0"
              />
            </Panel>
            <Panel title="参数">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={`尺寸 ${size}px`}>
                  <input
                    type="range"
                    min={128}
                    max={640}
                    step={16}
                    value={size}
                    onChange={(e) => setSize(Number(e.target.value))}
                    className="w-full accent-[var(--brand)]"
                  />
                </Field>
                <Field label="容错级别">
                  <Select value={level} onChange={(e) => setLevel(e.target.value as Level)}>
                    <option value="L">L · 约 7%</option>
                    <option value="M">M · 约 15%</option>
                    <option value="Q">Q · 约 25%</option>
                    <option value="H">H · 约 30%（可叠 Logo）</option>
                  </Select>
                </Field>
                <Field label="前景色">
                  <div className="flex gap-2">
                    <input
                      type="color"
                      value={dark}
                      onChange={(e) => setDark(e.target.value)}
                      className="h-9 w-12 cursor-pointer rounded-lg border border-line bg-surface"
                    />
                    <Input value={dark} onChange={(e) => setDark(e.target.value)} className="font-mono" />
                  </div>
                </Field>
                <Field label="背景色">
                  <div className="flex gap-2">
                    <input
                      type="color"
                      value={light}
                      onChange={(e) => setLight(e.target.value)}
                      className="h-9 w-12 cursor-pointer rounded-lg border border-line bg-surface"
                    />
                    <Input value={light} onChange={(e) => setLight(e.target.value)} className="font-mono" />
                  </div>
                </Field>
                <Field label={`静默边距 ${margin}`}>
                  <input
                    type="range"
                    min={0}
                    max={8}
                    value={margin}
                    onChange={(e) => setMargin(Number(e.target.value))}
                    className="w-full accent-[var(--brand)]"
                  />
                </Field>
              </div>
            </Panel>
            {genErr && <Alert>{genErr}</Alert>}
          </div>

          <Panel
            title="预览"
            actions={
              <Button size="sm" variant="ghost" onClick={downloadPng} disabled={!text || Boolean(genErr)}>
                <Download size={14} />
                下载 PNG
              </Button>
            }
          >
            <div className="grid place-items-center">
              <canvas ref={canvasRef} className="max-w-full rounded-lg" />
            </div>
          </Panel>
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          <Panel title="上传图片">
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line py-12 text-sm text-muted hover:border-brand/60">
              <Upload size={22} />
              点击选择图片，或把截图拖到这里
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void decodeFile(f)
                  e.target.value = ''
                }}
              />
            </label>
            {preview && <img src={preview} alt="待识别图片" className="mt-3 max-h-64 rounded-lg border border-line" />}
          </Panel>
          <Panel title="识别结果" actions={<CopyButton text={readResult} />}>
            {readErr ? (
              <Alert>{readErr}</Alert>
            ) : readResult ? (
              <>
                <TextArea readOnly value={readResult} className="min-h-[160px]" />
                {/^https?:\/\//i.test(readResult) && (
                  <a
                    href={readResult}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="mt-2 inline-block text-xs text-brand"
                  >
                    在新标签页打开这个链接
                  </a>
                )}
              </>
            ) : (
              <p className="py-10 text-center text-sm text-muted">选择一张含二维码的图片</p>
            )}
          </Panel>
        </div>
      )}
    </ToolShell>
  )
}
