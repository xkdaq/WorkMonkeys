import { useMemo, useState } from 'react'
import ToolShell from '../../../components/ToolShell'
import {
  Alert,
  Button,
  ClearButton,
  CopyButton,
  Input,
  KV,
  Panel,
  Segmented,
  TextArea,
  Toolbar,
} from '../../../components/ui'
import { bytesFromHex, errText, hexFromBytes } from '../../../lib/codec'

type Dir = 'enc' | 'dec'
type Sep = 'none' | 'space' | 'comma' | 'zerox'

const SEPS: Record<Sep, { join: string; wrap?: (h: string) => string }> = {
  none: { join: '' },
  space: { join: ' ' },
  comma: { join: ', ' },
  zerox: { join: ', ', wrap: (h) => `0x${h}` },
}

export default function HexCodec() {
  const [dir, setDir] = useState<Dir>('enc')
  const [sep, setSep] = useState<Sep>('space')
  const [upper, setUpper] = useState(false)
  const [input, setInput] = useState('')

  const { out, err } = useMemo(() => {
    if (!input) return { out: '', err: '' }
    try {
      if (dir === 'enc') {
        const bytes = new TextEncoder().encode(input)
        const conf = SEPS[sep]
        const list = Array.from(bytes, (b) => {
          const h = b.toString(16).padStart(2, '0')
          const cased = upper ? h.toUpperCase() : h
          return conf.wrap ? conf.wrap(cased) : cased
        })
        return { out: list.join(conf.join), err: '' }
      }
      return { out: new TextDecoder().decode(bytesFromHex(input)), err: '' }
    } catch (e) {
      return { out: '', err: errText(e) }
    }
  }, [input, dir, sep, upper])

  /* ---- 数值进制换算 ---- */
  const [num, setNum] = useState('255')
  const [numBase, setNumBase] = useState(10)
  const numConv = useMemo(() => {
    const clean = num.trim().replace(/^0[xbo]/i, '')
    if (!clean) return null
    const v = parseInt(clean, numBase)
    if (Number.isNaN(v)) return null
    return {
      dec: v.toString(10),
      hex: v.toString(16).toUpperCase(),
      oct: v.toString(8),
      bin: v.toString(2),
      char: v >= 32 && v <= 0x10ffff ? String.fromCodePoint(v) : '—',
    }
  }, [num, numBase])

  return (
    <ToolShell title="进制 / Hex 转换" desc="上半部分做「文本 ↔ 十六进制字节」，下半部分做单个数值的 2/8/10/16 进制换算。">
      <Toolbar>
        <Segmented
          value={dir}
          onChange={setDir}
          options={[
            { value: 'enc', label: '文本 → Hex' },
            { value: 'dec', label: 'Hex → 文本' },
          ]}
        />
        {dir === 'enc' && (
          <>
            <Segmented
              value={sep}
              onChange={setSep}
              options={[
                { value: 'none', label: '连写' },
                { value: 'space', label: '空格' },
                { value: 'comma', label: '逗号' },
                { value: 'zerox', label: '0x 数组' },
              ]}
            />
            <label className="flex h-9 cursor-pointer items-center gap-2 text-xs text-muted select-none">
              <input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} />
              大写
            </label>
          </>
        )}
        <div className="flex-1" />
        <Button size="sm" onClick={() => setInput(dir === 'enc' ? 'WorkMonkeys 打工猴' : hexFromBytes(new TextEncoder().encode('WorkMonkeys'), ' '))}>
          示例
        </Button>
      </Toolbar>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title={dir === 'enc' ? '文本' : 'Hex'} actions={<ClearButton onClick={() => setInput('')} />} bodyClassName="p-0">
          <TextArea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={dir === 'enc' ? '输入文本…' : '输入十六进制，支持 0x / 空格 / 逗号分隔'}
            className="min-h-[200px] rounded-none border-0"
          />
        </Panel>
        <Panel title={dir === 'enc' ? 'Hex' : '文本'} actions={<CopyButton text={out} />} bodyClassName={err ? 'p-3' : 'p-0'}>
          {err ? <Alert>{err}</Alert> : <TextArea readOnly value={out} className="min-h-[200px] rounded-none border-0" />}
        </Panel>
      </div>

      <Panel title="数值进制换算">
        <div className="flex flex-col gap-3">
          <Toolbar>
            <Input value={num} onChange={(e) => setNum(e.target.value)} className="max-w-xs font-mono" placeholder="输入数值" />
            <Segmented
              value={String(numBase)}
              onChange={(v) => setNumBase(Number(v))}
              options={[
                { value: '2', label: '二进制' },
                { value: '8', label: '八进制' },
                { value: '10', label: '十进制' },
                { value: '16', label: '十六进制' },
              ]}
            />
          </Toolbar>
          {numConv ? (
            <div>
              <KV k="十进制 DEC" v={numConv.dec} />
              <KV k="十六进制 HEX" v={`0x${numConv.hex}`} />
              <KV k="八进制 OCT" v={`0o${numConv.oct}`} />
              <KV k="二进制 BIN" v={`0b${numConv.bin}`} />
              <KV k="对应字符" v={numConv.char} />
            </div>
          ) : (
            <Alert kind="warn">当前输入在所选进制下不是合法数值</Alert>
          )}
        </div>
      </Panel>
    </ToolShell>
  )
}
