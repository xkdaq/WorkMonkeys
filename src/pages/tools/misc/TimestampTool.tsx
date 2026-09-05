import { useEffect, useMemo, useState } from 'react'
import ToolShell from '../../../components/ToolShell'
import { Alert, Button, CopyButton, Field, Input, KV, Panel, Segmented, Select, Toolbar } from '../../../components/ui'

const ZONES = [
  { id: 'local', label: '本机时区' },
  { id: 'UTC', label: 'UTC' },
  { id: 'Asia/Shanghai', label: '北京 UTC+8' },
  { id: 'Asia/Tokyo', label: '东京 UTC+9' },
  { id: 'Asia/Jakarta', label: '雅加达 UTC+7' },
  { id: 'Asia/Kolkata', label: '印度 UTC+5:30' },
  { id: 'Europe/London', label: '伦敦' },
  { id: 'America/New_York', label: '纽约' },
  { id: 'America/Los_Angeles', label: '洛杉矶' },
]

function fmt(d: Date, zone: string) {
  const opts: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }
  if (zone !== 'local') opts.timeZone = zone
  return new Intl.DateTimeFormat('zh-CN', opts).format(d)
}

function relative(d: Date) {
  const diff = d.getTime() - Date.now()
  const abs = Math.abs(diff)
  const units: Array<[number, string]> = [
    [86400000 * 365, '年'],
    [86400000 * 30, '个月'],
    [86400000, '天'],
    [3600000, '小时'],
    [60000, '分钟'],
    [1000, '秒'],
  ]
  for (const [ms, name] of units) {
    if (abs >= ms) {
      const n = Math.round(abs / ms)
      return diff >= 0 ? `${n} ${name}后` : `${n} ${name}前`
    }
  }
  return '就在此刻'
}

/** 把 datetime-local 的字符串按本机时区解析 */
function localInputToDate(v: string): Date | null {
  if (!v) return null
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}

function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

type TsResult =
  | { kind: 'err'; msg: string }
  | { kind: 'ok'; d: Date; ms: number; guessed: string }

export default function TimestampTool() {
  const [now, setNow] = useState(() => Date.now())
  const [zone, setZone] = useState('local')
  const [unit, setUnit] = useState<'auto' | 's' | 'ms'>('auto')
  const [tsInput, setTsInput] = useState('')
  const [dateInput, setDateInput] = useState(() => toLocalInput(new Date()))

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  const parsedTs = useMemo<TsResult | null>(() => {
    const raw = tsInput.trim()
    if (!raw) return null
    if (!/^-?\d+(\.\d+)?$/.test(raw)) return { kind: 'err', msg: '请输入纯数字时间戳' }
    const n = Number(raw)
    const ms = unit === 'ms' ? n : unit === 's' ? n * 1000 : Math.abs(n) < 1e11 ? n * 1000 : n
    const d = new Date(ms)
    if (Number.isNaN(d.getTime())) return { kind: 'err', msg: '超出可表示的时间范围' }
    const guessed = unit === 'auto' ? (Math.abs(n) < 1e11 ? '秒' : '毫秒') : unit === 's' ? '秒' : '毫秒'
    return { kind: 'ok', d, ms, guessed }
  }, [tsInput, unit])

  const dateToTs = useMemo(() => {
    const d = localInputToDate(dateInput)
    if (!d) return null
    return { sec: Math.floor(d.getTime() / 1000), ms: d.getTime(), iso: d.toISOString() }
  }, [dateInput])

  return (
    <ToolShell title="时间戳转换" desc="秒 / 毫秒与日期互转，可切时区看同一时刻在各地的本地时间。">
      <Panel title="当前时间">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
          <div>
            <div className="text-xs text-muted">秒</div>
            <div className="flex items-center gap-2">
              <code className="font-mono text-xl font-bold">{Math.floor(now / 1000)}</code>
              <CopyButton text={String(Math.floor(now / 1000))} label="" />
            </div>
          </div>
          <div>
            <div className="text-xs text-muted">毫秒</div>
            <div className="flex items-center gap-2">
              <code className="font-mono text-xl font-bold">{now}</code>
              <CopyButton text={String(now)} label="" />
            </div>
          </div>
          <div>
            <div className="text-xs text-muted">本机时间</div>
            <code className="font-mono text-sm">{fmt(new Date(now), 'local')}</code>
          </div>
        </div>
      </Panel>

      <Toolbar>
        <Field label="显示时区">
          <Select value={zone} onChange={(e) => setZone(e.target.value)} className="w-48">
            {ZONES.map((z) => (
              <option key={z.id} value={z.id}>
                {z.label}
              </option>
            ))}
          </Select>
        </Field>
      </Toolbar>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="时间戳 → 日期">
          <div className="flex flex-col gap-3">
            <Toolbar>
              <Input
                value={tsInput}
                onChange={(e) => setTsInput(e.target.value)}
                placeholder="例如 1717238400 或 1717238400000"
                className="font-mono"
              />
              <Segmented
                value={unit}
                onChange={setUnit}
                options={[
                  { value: 'auto', label: '自动' },
                  { value: 's', label: '秒' },
                  { value: 'ms', label: '毫秒' },
                ]}
              />
              <Button size="sm" onClick={() => setTsInput(String(Math.floor(Date.now() / 1000)))}>
                填入当前
              </Button>
            </Toolbar>
            {parsedTs?.kind === 'err' && <Alert>{parsedTs.msg}</Alert>}
            {parsedTs?.kind === 'ok' && (
              <div>
                <KV k="识别为" v={`${parsedTs.guessed}级时间戳`} />
                <KV k={ZONES.find((z) => z.id === zone)?.label ?? zone} v={fmt(parsedTs.d, zone)} />
                <KV k="ISO 8601" v={parsedTs.d.toISOString()} />
                <KV k="相对现在" v={relative(parsedTs.d)} />
                <KV k="秒 / 毫秒" v={`${Math.floor(parsedTs.ms / 1000)} / ${parsedTs.ms}`} />
              </div>
            )}
          </div>
        </Panel>

        <Panel title="日期 → 时间戳">
          <div className="flex flex-col gap-3">
            <Toolbar>
              <Input
                type="datetime-local"
                step={1}
                value={dateInput}
                onChange={(e) => setDateInput(e.target.value)}
                className="font-mono"
              />
              <Button size="sm" onClick={() => setDateInput(toLocalInput(new Date()))}>
                现在
              </Button>
            </Toolbar>
            {dateToTs ? (
              <div>
                <KV
                  k="秒"
                  v={
                    <span className="flex items-center gap-2">
                      {dateToTs.sec}
                      <CopyButton text={String(dateToTs.sec)} label="" />
                    </span>
                  }
                />
                <KV
                  k="毫秒"
                  v={
                    <span className="flex items-center gap-2">
                      {dateToTs.ms}
                      <CopyButton text={String(dateToTs.ms)} label="" />
                    </span>
                  }
                />
                <KV k="ISO 8601" v={dateToTs.iso} />
                <KV k={ZONES.find((z) => z.id === zone)?.label ?? zone} v={fmt(new Date(dateToTs.ms), zone)} />
              </div>
            ) : (
              <Alert>日期格式不正确</Alert>
            )}
          </div>
        </Panel>
      </div>
    </ToolShell>
  )
}
