import { useMemo, useState } from 'react'
import ToolShell from '../../../components/ToolShell'
import { Button, ClearButton, CopyButton, Panel, Segmented, TextArea, Toolbar } from '../../../components/ui'

type Fmt = 'u' | 'x' | 'dec' | 'cp'

const FORMATS: Array<{ value: Fmt; label: string; sample: string }> = [
  { value: 'u', label: '\\uXXXX', sample: '\\u6df1\\u5733' },
  { value: 'x', label: '\\xXX（UTF-8 字节）', sample: '\\xe6\\xb7\\xb1' },
  { value: 'dec', label: '&#NNN;', sample: '&#28145;' },
  { value: 'cp', label: 'U+XXXX', sample: 'U+6DF1' },
]

function encode(text: string, fmt: Fmt, onlyNonAscii: boolean): string {
  if (fmt === 'x') {
    const bytes = new TextEncoder().encode(text)
    return Array.from(bytes)
      .map((b) => (onlyNonAscii && b < 128 ? String.fromCharCode(b) : `\\x${b.toString(16).padStart(2, '0')}`))
      .join('')
  }
  return Array.from(text)
    .map((ch) => {
      const cp = ch.codePointAt(0)!
      if (onlyNonAscii && cp < 128) return ch
      switch (fmt) {
        case 'u':
          // 星形平面字符要拆成代理对
          return cp > 0xffff
            ? Array.from(ch)
                .map((c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
                .join('')
            : `\\u${cp.toString(16).padStart(4, '0')}`
        case 'dec':
          return `&#${cp};`
        case 'cp':
          return `U+${cp.toString(16).toUpperCase().padStart(4, '0')} `
        default:
          return ch
      }
    })
    .join('')
    .trimEnd()
}

function decode(text: string): string {
  let s = text
  // \xNN 视为 UTF-8 字节序列，先整体还原
  if (/\\x[0-9a-f]{2}/i.test(s)) {
    const bytes: number[] = []
    const re = /\\x([0-9a-f]{2})|([\s\S])/gi
    let m: RegExpExecArray | null
    while ((m = re.exec(s))) {
      if (m[1]) bytes.push(parseInt(m[1], 16))
      else if (m[2]) bytes.push(...new TextEncoder().encode(m[2]))
    }
    s = new TextDecoder().decode(new Uint8Array(bytes))
  }
  s = s.replace(/\\u\{([0-9a-f]+)\}/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
  s = s.replace(/\\u([0-9a-f]{4})/gi, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
  s = s.replace(/U\+([0-9a-f]{4,6})/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
  s = s.replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
  s = s.replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
  return s
}

export default function UnicodeCodec() {
  const [dir, setDir] = useState<'enc' | 'dec'>('enc')
  const [fmt, setFmt] = useState<Fmt>('u')
  const [onlyNonAscii, setOnlyNonAscii] = useState(true)
  const [input, setInput] = useState('')

  const out = useMemo(() => {
    if (!input) return ''
    return dir === 'enc' ? encode(input, fmt, onlyNonAscii) : decode(input)
  }, [input, dir, fmt, onlyNonAscii])

  const table = useMemo(() => {
    const src = dir === 'enc' ? input : out
    return Array.from(src)
      .slice(0, 200)
      .map((ch) => {
        const cp = ch.codePointAt(0)!
        return {
          ch,
          cp,
          hex: `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`,
          utf8: Array.from(new TextEncoder().encode(ch))
            .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
            .join(' '),
        }
      })
  }, [dir, input, out])

  return (
    <ToolShell title="Unicode / 转义" desc="中文与各种转义写法互转。解码方向会自动识别 \\uXXXX、\\xXX、U+XXXX、&#NNN; 混排。">
      <Toolbar>
        <Segmented
          value={dir}
          onChange={setDir}
          options={[
            { value: 'enc', label: '编码' },
            { value: 'dec', label: '解码' },
          ]}
        />
        {dir === 'enc' && (
          <>
            <Segmented value={fmt} onChange={setFmt} options={FORMATS.map((f) => ({ value: f.value, label: f.label }))} />
            <label className="flex h-9 cursor-pointer items-center gap-2 text-xs text-muted select-none">
              <input type="checkbox" checked={onlyNonAscii} onChange={(e) => setOnlyNonAscii(e.target.checked)} />
              只转非 ASCII
            </label>
          </>
        )}
        <div className="flex-1" />
        <Button size="sm" onClick={() => setInput(dir === 'enc' ? '深圳 WorkMonkeys 🐒' : '\\u6df1\\u5733 &#128018;')}>
          示例
        </Button>
      </Toolbar>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="输入" actions={<ClearButton onClick={() => setInput('')} />} bodyClassName="p-0">
          <TextArea value={input} onChange={(e) => setInput(e.target.value)} className="min-h-[240px] rounded-none border-0" />
        </Panel>
        <Panel title="结果" actions={<CopyButton text={out} />} bodyClassName="p-0">
          <TextArea readOnly value={out} className="min-h-[240px] rounded-none border-0" />
        </Panel>
      </div>

      {table.length > 0 && (
        <Panel title={`码点明细 · 前 ${table.length} 个字符`} bodyClassName="p-0">
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-surface-2 text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">字符</th>
                  <th className="px-3 py-2 font-medium">码点</th>
                  <th className="px-3 py-2 font-medium">十进制</th>
                  <th className="px-3 py-2 font-medium">UTF-8 字节</th>
                </tr>
              </thead>
              <tbody>
                {table.map((r, i) => (
                  <tr key={i} className="border-t border-line">
                    <td className="px-3 py-1.5 font-mono">{r.ch === '\n' ? '\\n' : r.ch === ' ' ? '␠' : r.ch}</td>
                    <td className="px-3 py-1.5 font-mono">{r.hex}</td>
                    <td className="px-3 py-1.5 font-mono">{r.cp}</td>
                    <td className="px-3 py-1.5 font-mono">{r.utf8}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </ToolShell>
  )
}
