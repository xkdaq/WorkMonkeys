import { useMemo, useState } from 'react'
import { KeyRound } from 'lucide-react'
import ToolShell from '../../../components/ToolShell'
import {
  Alert,
  Button,
  CopyButton,
  Field,
  Input,
  Panel,
  TextArea,
  Toolbar,
  cx,
} from '../../../components/ui'
import { errText } from '../../../lib/codec'
import {
  AMBIGUOUS,
  CHARSETS,
  MAX_COUNT,
  MAX_LENGTH,
  buildPool,
  entropyBits,
  randomStrings,
} from '../../../lib/random'
import type { CharsetId } from '../../../lib/random'

interface Params {
  length: string
  count: string
  picked: CharsetId[]
  extra: string
  noAmbiguous: boolean
  requireEach: boolean
}

const CHARSET_LABELS: Array<{ id: CharsetId; label: string }> = [
  { id: 'lower', label: '小写 a-z' },
  { id: 'upper', label: '大写 A-Z' },
  { id: 'digit', label: '数字 0-9' },
  { id: 'symbol', label: `符号 ${CHARSETS.symbol.slice(0, 6)}…` },
]

const DEFAULTS: Params = {
  length: '16',
  count: '1',
  picked: ['lower', 'upper', 'digit'],
  extra: '',
  noAmbiguous: false,
  requireEach: false,
}

const PRESETS: Array<{ label: string } & Partial<Params>> = [
  {
    label: '强密码 16 位',
    length: '16',
    picked: ['lower', 'upper', 'digit', 'symbol'],
    extra: '',
    requireEach: true,
    noAmbiguous: true,
  },
  { label: 'API Key 32 位', length: '32', picked: ['lower', 'upper', 'digit'], extra: '', requireEach: false, noAmbiguous: false },
  { label: '十六进制 32 位', length: '32', picked: ['digit'], extra: 'abcdef', requireEach: false, noAmbiguous: false },
  { label: '数字验证码 6 位', length: '6', picked: ['digit'], extra: '', requireEach: false, noAmbiguous: false },
  { label: '小写+数字 8 位', length: '8', picked: ['lower', 'digit'], extra: '', requireEach: false, noAmbiguous: true },
]

function num(s: string): number | null {
  const t = s.trim()
  if (!t) return null
  const n = Number(t)
  return Number.isInteger(n) ? n : null
}

/** 生成前把参数逐条校验掉，错误信息直接给用户看 */
function build(p: Params): string[] {
  const length = num(p.length)
  const count = num(p.count)
  if (length === null || length < 1) throw new Error('长度要填 1 以上的整数')
  if (length > MAX_LENGTH) throw new Error(`长度最多 ${MAX_LENGTH} 位`)
  if (count === null || count < 1) throw new Error('数量要填 1 以上的整数')
  if (count > MAX_COUNT) throw new Error(`一次最多生成 ${MAX_COUNT} 条`)
  return randomStrings({ ...p, length, count })
}

export default function RandomStringTool() {
  const [p, setP] = useState<Params>(DEFAULTS)
  // 首屏先给一条结果，页面不至于是空的；默认参数不会抛错
  const [state, setState] = useState<{ list: string[]; err: string }>(() => ({
    list: build(DEFAULTS),
    err: '',
  }))

  /** 参数改动不自动重掷 —— 随机结果应该由用户点出来，不然改个长度就跳一次 */
  const run = (next: Params = p) => {
    try {
      setState({ list: build(next), err: '' })
    } catch (e) {
      setState({ list: [], err: errText(e) })
    }
  }

  const set = (patch: Partial<Params>) => setP((prev) => ({ ...prev, ...patch }))

  const toggleCharset = (id: CharsetId) =>
    set({ picked: p.picked.includes(id) ? p.picked.filter((x) => x !== id) : [...p.picked, id] })

  /** 预设改完参数立刻出结果，少点一次「生成」 */
  const applyPreset = (preset: Partial<Params>) => {
    const next = { ...p, ...preset }
    setP(next)
    run(next)
  }

  // 字符池实时跟着勾选走，让用户在生成前就看到实际可用字符和强度
  const stat = useMemo(() => {
    const { pool } = buildPool(p.picked, p.extra, p.noAmbiguous)
    const length = num(p.length) ?? 0
    return { size: pool.length, bits: entropyBits(pool.length, length), preview: pool.join('') }
  }, [p.picked, p.extra, p.noAmbiguous, p.length])

  const text = state.list.join('\n')

  return (
    <ToolShell
      title="随机字符串生成"
      desc="按选定字符集生成随机串，适合造密码、token、测试数据。取值走浏览器的 crypto 随机源并做拒绝采样，分布是均匀的。"
    >
      <Panel title="参数">
        <Toolbar className="mb-3">
          {CHARSET_LABELS.map((c) => (
            <label
              key={c.id}
              className={cx(
                'flex h-9 cursor-pointer items-center gap-2 text-xs select-none',
                p.picked.includes(c.id) ? 'text-fg' : 'text-muted',
              )}
            >
              <input
                type="checkbox"
                checked={p.picked.includes(c.id)}
                onChange={() => toggleCharset(c.id)}
              />
              {c.label}
            </label>
          ))}
          <div className="flex-1" />
          <Button variant="primary" onClick={() => run()}>
            <KeyRound size={15} />
            生成
          </Button>
        </Toolbar>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="长度" hint={`1 ~ ${MAX_LENGTH} 位`}>
            <Input
              value={p.length}
              onChange={(e) => set({ length: e.target.value })}
              inputMode="numeric"
              className="font-mono"
            />
          </Field>
          <Field label="数量" hint={`一次最多 ${MAX_COUNT} 条`}>
            <Input
              value={p.count}
              onChange={(e) => set({ count: e.target.value })}
              inputMode="numeric"
              className="font-mono"
            />
          </Field>
          <Field label="额外字符" hint="上面全不勾时，这里就是完整的自定义字符集">
            <Input
              value={p.extra}
              onChange={(e) => set({ extra: e.target.value })}
              placeholder="想额外加进池子的字符，重复的会自动去掉"
              className="font-mono"
            />
          </Field>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line pt-3">
          <label className="flex h-8 cursor-pointer items-center gap-2 text-xs text-muted select-none">
            <input
              type="checkbox"
              checked={p.noAmbiguous}
              onChange={(e) => set({ noAmbiguous: e.target.checked })}
            />
            排除易混淆字符（{AMBIGUOUS}）
          </label>
          <label className="flex h-8 cursor-pointer items-center gap-2 text-xs text-muted select-none">
            <input
              type="checkbox"
              checked={p.requireEach}
              onChange={(e) => set({ requireEach: e.target.checked })}
            />
            每类字符至少出现一次
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
          <span className="text-xs text-muted">常用场景</span>
          {PRESETS.map((preset) => (
            <Button key={preset.label} size="sm" onClick={() => applyPreset(preset)}>
              {preset.label}
            </Button>
          ))}
        </div>

        <p className="mt-3 text-xs text-muted">
          字符池共 <span className="font-mono text-fg">{stat.size}</span> 个字符
          {stat.bits > 0 && (
            <>
              {' · '}单条强度约 <span className="font-mono text-fg">{stat.bits}</span> bit
            </>
          )}
          {stat.size > 0 && <span className="mt-1 block font-mono break-all opacity-70">{stat.preview}</span>}
        </p>
      </Panel>

      {state.err ? <Alert>{state.err}</Alert> : null}

      {state.list.length > 0 && (
        <Panel
          title={
            <span className="flex items-baseline gap-2">
              结果
              <span className="text-xs font-normal text-muted">共 {state.list.length} 条</span>
            </span>
          }
          actions={
            <>
              <CopyButton text={text} />
              <Button size="sm" onClick={() => run()}>
                <KeyRound size={14} />
                再来一次
              </Button>
            </>
          }
        >
          {state.list.length === 1 ? (
            <div className="py-5 text-center font-mono text-2xl font-bold break-all text-brand">{text}</div>
          ) : (
            <TextArea value={text} readOnly rows={Math.min(16, state.list.length + 1)} />
          )}
        </Panel>
      )}
    </ToolShell>
  )
}
