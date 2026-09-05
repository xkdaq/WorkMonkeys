import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import ToolShell from '../../../components/ToolShell'
import { Button, CopyButton, Field, Input, Panel, Segmented, TextArea, Toolbar } from '../../../components/ui'

type Kind = 'uuid' | 'nano' | 'password' | 'hex'

const NANO_ALPHABET = 'useandom26T198340PX75pxJACKVERYMINDBUSHWOLFGQZbfghjklqvwyzrict'

function randomInts(n: number): Uint32Array {
  const a = new Uint32Array(n)
  crypto.getRandomValues(a)
  return a
}

function pick(alphabet: string, len: number): string {
  const nums = randomInts(len)
  let s = ''
  for (let i = 0; i < len; i++) s += alphabet[nums[i] % alphabet.length]
  return s
}

function uuidV4(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

const SETS = {
  lower: 'abcdefghijkmnopqrstuvwxyz',
  upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
  digit: '23456789',
  symbol: '!@#$%^&*-_=+?',
}

export default function UuidTool() {
  const [kind, setKind] = useState<Kind>('uuid')
  const [count, setCount] = useState(10)
  const [len, setLen] = useState(21)
  const [upperUuid, setUpperUuid] = useState(false)
  const [noDash, setNoDash] = useState(false)
  const [useUpper, setUseUpper] = useState(true)
  const [useDigit, setUseDigit] = useState(true)
  const [useSymbol, setUseSymbol] = useState(true)
  const [out, setOut] = useState('')

  const generate = useCallback(() => {
    const n = Math.min(Math.max(count, 1), 500)
    const lines: string[] = []
    for (let i = 0; i < n; i++) {
      if (kind === 'uuid') {
        let v = uuidV4()
        if (noDash) v = v.replace(/-/g, '')
        lines.push(upperUuid ? v.toUpperCase() : v)
      } else if (kind === 'nano') {
        lines.push(pick(NANO_ALPHABET, Math.min(Math.max(len, 4), 128)))
      } else if (kind === 'hex') {
        const bytes = new Uint8Array(Math.min(Math.max(len, 4), 128))
        crypto.getRandomValues(bytes)
        lines.push(Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''))
      } else {
        let alphabet = SETS.lower
        if (useUpper) alphabet += SETS.upper
        if (useDigit) alphabet += SETS.digit
        if (useSymbol) alphabet += SETS.symbol
        lines.push(pick(alphabet, Math.min(Math.max(len, 6), 128)))
      }
    }
    setOut(lines.join('\n'))
  }, [kind, count, len, upperUuid, noDash, useUpper, useDigit, useSymbol])

  useEffect(() => {
    generate()
  }, [generate])

  return (
    <ToolShell title="UUID / 随机串" desc="全部走 crypto.getRandomValues 生成，适合造测试数据、设备号和临时密码。">
      <Toolbar>
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { value: 'uuid', label: 'UUID v4' },
            { value: 'nano', label: 'NanoID 风格' },
            { value: 'hex', label: 'Hex 随机' },
            { value: 'password', label: '随机密码' },
          ]}
        />
        <Field label="数量">
          <Input
            type="number"
            min={1}
            max={500}
            value={count}
            onChange={(e) => setCount(Number(e.target.value) || 1)}
            className="w-24"
          />
        </Field>
        {kind !== 'uuid' && (
          <Field label={kind === 'hex' ? '字节数' : '长度'}>
            <Input
              type="number"
              min={4}
              max={128}
              value={len}
              onChange={(e) => setLen(Number(e.target.value) || 8)}
              className="w-24"
            />
          </Field>
        )}
        <div className="flex-1" />
        <Button variant="primary" size="sm" onClick={generate}>
          <RefreshCw size={14} />
          重新生成
        </Button>
      </Toolbar>

      {kind === 'uuid' && (
        <Toolbar>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted select-none">
            <input type="checkbox" checked={upperUuid} onChange={(e) => setUpperUuid(e.target.checked)} />
            大写
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted select-none">
            <input type="checkbox" checked={noDash} onChange={(e) => setNoDash(e.target.checked)} />
            去掉连字符
          </label>
        </Toolbar>
      )}

      {kind === 'password' && (
        <Toolbar>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted select-none">
            <input type="checkbox" checked={useUpper} onChange={(e) => setUseUpper(e.target.checked)} />
            含大写
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted select-none">
            <input type="checkbox" checked={useDigit} onChange={(e) => setUseDigit(e.target.checked)} />
            含数字
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted select-none">
            <input type="checkbox" checked={useSymbol} onChange={(e) => setUseSymbol(e.target.checked)} />
            含符号
          </label>
          <span className="text-xs text-muted">已排除 0/O、1/l/I 等易混字符</span>
        </Toolbar>
      )}

      <Panel title={`结果 · ${out ? out.split('\n').length : 0} 条`} actions={<CopyButton text={out} />} bodyClassName="p-0">
        <TextArea readOnly value={out} className="min-h-[380px] rounded-none border-0" />
      </Panel>
    </ToolShell>
  )
}
