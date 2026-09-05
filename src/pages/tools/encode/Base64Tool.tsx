import { useMemo, useRef, useState } from 'react'
import { Upload } from 'lucide-react'
import ToolShell from '../../../components/ToolShell'
import {
  Alert,
  Button,
  ClearButton,
  CopyButton,
  Panel,
  Segmented,
  TextArea,
  Toolbar,
} from '../../../components/ui'
import { base64Decode, base64Encode, base64FromBytes, errText, humanSize } from '../../../lib/codec'

type Dir = 'enc' | 'dec'

export default function Base64Tool() {
  const [dir, setDir] = useState<Dir>('enc')
  const [urlSafe, setUrlSafe] = useState(false)
  const [input, setInput] = useState('')
  const [fileInfo, setFileInfo] = useState<{ name: string; size: number; mime: string } | null>(null)
  const [fileB64, setFileB64] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const { out, err } = useMemo(() => {
    if (!input) return { out: '', err: '' }
    try {
      return { out: dir === 'enc' ? base64Encode(input, urlSafe) : base64Decode(input), err: '' }
    } catch (e) {
      return { out: '', err: errText(e) }
    }
  }, [input, dir, urlSafe])

  /** 解码方向下，如果内容像图片就给个预览 */
  const preview = useMemo(() => {
    if (dir !== 'dec' || !input.trim()) return ''
    const raw = input.trim()
    if (raw.startsWith('data:image/')) return raw
    try {
      const head = raw.replace(/\s+/g, '').slice(0, 16)
      if (/^\/9j\//.test(head)) return `data:image/jpeg;base64,${raw}`
      if (/^iVBORw0KGgo/.test(head)) return `data:image/png;base64,${raw}`
      if (/^R0lGOD/.test(head)) return `data:image/gif;base64,${raw}`
      if (/^UklGR/.test(head)) return `data:image/webp;base64,${raw}`
      return ''
    } catch {
      return ''
    }
  }, [dir, input])

  async function onFile(file: File) {
    const buf = new Uint8Array(await file.arrayBuffer())
    setDir('enc')
    setFileInfo({ name: file.name, size: file.size, mime: file.type || 'application/octet-stream' })
    const b64 = base64FromBytes(buf, urlSafe)
    setInput('')
    setFileB64(`data:${file.type || 'application/octet-stream'};base64,${b64}`)
  }

  return (
    <ToolShell title="Base64 编解码" desc="文本按 UTF-8 处理；也可以直接拖入文件转成 Data URL。">
      <Toolbar>
        <Segmented
          value={dir}
          onChange={setDir}
          options={[
            { value: 'enc', label: '编码' },
            { value: 'dec', label: '解码' },
          ]}
        />
        <label className="flex h-9 cursor-pointer items-center gap-2 text-xs text-muted select-none">
          <input type="checkbox" checked={urlSafe} onChange={(e) => setUrlSafe(e.target.checked)} />
          URL-safe（-_ 且去掉尾部 =）
        </label>
        <div className="flex-1" />
        <Button size="sm" onClick={() => fileRef.current?.click()}>
          <Upload size={14} />
          选择文件
        </Button>
        <input
          ref={fileRef}
          type="file"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void onFile(f)
            e.target.value = ''
          }}
        />
      </Toolbar>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel
          title={dir === 'enc' ? '原文' : 'Base64'}
          actions={<ClearButton onClick={() => { setInput(''); setFileB64(''); setFileInfo(null) }} />}
          bodyClassName="p-0"
        >
          <TextArea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={dir === 'enc' ? '输入要编码的文本…' : '粘贴 Base64…'}
            className="min-h-[300px] rounded-none border-0"
          />
        </Panel>
        <Panel
          title={dir === 'enc' ? 'Base64' : '原文'}
          actions={<CopyButton text={out} />}
          bodyClassName={err ? 'p-3' : 'p-0'}
        >
          {err ? <Alert>{err}</Alert> : <TextArea readOnly value={out} className="min-h-[300px] rounded-none border-0" />}
        </Panel>
      </div>

      {preview && (
        <Panel title="识别到图片，预览如下">
          <img src={preview} alt="Base64 预览" className="max-h-72 rounded-lg border border-line" />
        </Panel>
      )}

      {fileB64 && fileInfo && (
        <Panel
          title={`文件 Data URL · ${fileInfo.name} · ${humanSize(fileInfo.size)}`}
          actions={<CopyButton text={fileB64} />}
          bodyClassName="p-0"
        >
          {fileInfo.mime.startsWith('image/') && (
            <div className="border-b border-line p-3">
              <img src={fileB64} alt={fileInfo.name} className="max-h-60 rounded-lg border border-line" />
            </div>
          )}
          <TextArea readOnly value={fileB64} className="min-h-[160px] rounded-none border-0" />
        </Panel>
      )}
    </ToolShell>
  )
}
