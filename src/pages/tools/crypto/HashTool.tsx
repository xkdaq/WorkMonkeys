import { useMemo, useRef, useState } from 'react'
import CryptoJS from 'crypto-js'
import { Upload } from 'lucide-react'
import ToolShell from '../../../components/ToolShell'
import { Button, ClearButton, CopyButton, Panel, Segmented, TextArea, Toolbar } from '../../../components/ui'
import { humanSize } from '../../../lib/codec'
import { stringifyBy, wordArrayFromBytes } from '../../../lib/cryptoutil'
import type { OutEnc, WordArray } from '../../../lib/cryptoutil'

const ALGOS: Array<{ name: string; fn: (m: WordArray | string) => WordArray }> = [
  { name: 'MD5', fn: CryptoJS.MD5 },
  { name: 'SHA-1', fn: CryptoJS.SHA1 },
  { name: 'SHA-224', fn: CryptoJS.SHA224 },
  { name: 'SHA-256', fn: CryptoJS.SHA256 },
  { name: 'SHA-384', fn: CryptoJS.SHA384 },
  { name: 'SHA-512', fn: CryptoJS.SHA512 },
  { name: 'SHA3-256', fn: (m) => CryptoJS.SHA3(m, { outputLength: 256 }) },
  { name: 'RIPEMD-160', fn: CryptoJS.RIPEMD160 },
]

export default function HashTool() {
  const [text, setText] = useState('')
  const [outEnc, setOutEnc] = useState<OutEnc>('hex')
  const [upper, setUpper] = useState(false)
  const [file, setFile] = useState<{ name: string; size: number; wa: WordArray } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const rows = useMemo(() => {
    const src: WordArray | string | null = file ? file.wa : text ? text : null
    if (src === null) return []
    return ALGOS.map((a) => {
      const digest = stringifyBy(outEnc, a.fn(src))
      return { name: a.name, value: outEnc === 'hex' && upper ? digest.toUpperCase() : digest }
    })
  }, [text, file, outEnc, upper])

  async function onFile(f: File) {
    const buf = new Uint8Array(await f.arrayBuffer())
    setFile({ name: f.name, size: f.size, wa: wordArrayFromBytes(buf) })
    setText('')
  }

  return (
    <ToolShell title="哈希摘要" desc="常用摘要算法一次全算出来，文本按 UTF-8 处理，也可以直接选文件算校验和。">
      <Toolbar>
        <Segmented
          value={outEnc}
          onChange={setOutEnc}
          options={[
            { value: 'hex', label: 'Hex' },
            { value: 'base64', label: 'Base64' },
          ]}
        />
        {outEnc === 'hex' && (
          <label className="flex h-9 cursor-pointer items-center gap-2 text-xs text-muted select-none">
            <input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} />
            大写
          </label>
        )}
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

      <Panel
        title={file ? `文件：${file.name} · ${humanSize(file.size)}` : '输入文本'}
        actions={<ClearButton onClick={() => { setText(''); setFile(null) }} />}
        bodyClassName={file ? 'p-3' : 'p-0'}
      >
        {file ? (
          <p className="text-xs text-muted">已按文件字节计算摘要。清空后可切回文本模式。</p>
        ) : (
          <TextArea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="输入要计算摘要的内容…"
            className="min-h-[160px] rounded-none border-0"
          />
        )}
      </Panel>

      <Panel title="摘要结果" bodyClassName="p-0">
        {rows.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted">输入文本或选择文件后显示结果</div>
        ) : (
          <div className="divide-y divide-line">
            {rows.map((r) => (
              <div key={r.name} className="flex flex-wrap items-center gap-3 px-3 py-2">
                <span className="w-24 shrink-0 text-xs font-semibold text-muted">{r.name}</span>
                <code className="min-w-0 flex-1 font-mono text-xs break-all">{r.value}</code>
                <CopyButton text={r.value} label="" />
              </div>
            ))}
          </div>
        )}
      </Panel>
    </ToolShell>
  )
}
