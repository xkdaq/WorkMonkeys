/** 轻量 Cron 解析：支持 5 位（分 时 日 月 周）与 6 位（秒 分 时 日 月 周）表达式。 */

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']

export interface CronFields {
  sec: Set<number>
  min: Set<number>
  hour: Set<number>
  dom: Set<number>
  mon: Set<number>
  dow: Set<number>
  domRestricted: boolean
  dowRestricted: boolean
}

function parseField(raw: string, min: number, max: number, names?: string[]): Set<number> {
  const out = new Set<number>()
  const field = raw.trim().toUpperCase()
  if (field === '?' || field === '') return parseField('*', min, max, names)

  for (const part of field.split(',')) {
    const [rangePart, stepPart] = part.split('/')
    const step = stepPart ? Number(stepPart) : 1
    if (!Number.isInteger(step) || step < 1) throw new Error(`步长非法：${part}`)

    let lo: number
    let hi: number
    if (rangePart === '*') {
      lo = min
      hi = max
    } else if (rangePart.includes('-')) {
      const [a, b] = rangePart.split('-')
      lo = toNum(a, names)
      hi = toNum(b, names)
    } else {
      lo = toNum(rangePart, names)
      hi = stepPart ? max : lo
    }
    if (Number.isNaN(lo) || Number.isNaN(hi)) throw new Error(`无法识别的取值：${part}`)
    if (lo < min || hi > max || lo > hi) throw new Error(`取值超出范围（${min}-${max}）：${part}`)
    for (let v = lo; v <= hi; v += step) out.add(v)
  }
  return out
}

function toNum(token: string, names?: string[]): number {
  const t = token.trim().toUpperCase()
  if (names) {
    const idx = names.indexOf(t)
    if (idx >= 0) return idx + (names === MONTHS ? 1 : 0)
  }
  return Number(t)
}

export function parseCron(expr: string): CronFields {
  const parts = expr.trim().split(/\s+/)
  if (parts.length !== 5 && parts.length !== 6) {
    throw new Error(`需要 5 位或 6 位字段，当前是 ${parts.length} 位`)
  }
  const withSec = parts.length === 6
  const [sec, min, hour, dom, mon, dow] = withSec ? parts : ['0', ...parts]

  const dowSet = parseField(dow, 0, 7, DAYS)
  // cron 里 7 与 0 都表示周日
  if (dowSet.has(7)) dowSet.add(0)

  return {
    sec: parseField(sec, 0, 59),
    min: parseField(min, 0, 59),
    hour: parseField(hour, 0, 23),
    dom: parseField(dom, 1, 31),
    mon: parseField(mon, 1, 12, MONTHS),
    dow: dowSet,
    domRestricted: !isWildcard(dom),
    dowRestricted: !isWildcard(dow),
  }
}

function isWildcard(f: string) {
  const t = f.trim()
  return t === '*' || t === '?'
}

function dayMatches(f: CronFields, d: Date): boolean {
  const domOk = f.dom.has(d.getDate())
  const dowOk = f.dow.has(d.getDay())
  // 标准语义：日和周都限定时取「或」，否则取限定的那个
  if (f.domRestricted && f.dowRestricted) return domOk || dowOk
  if (f.domRestricted) return domOk
  if (f.dowRestricted) return dowOk
  return true
}

/** 从 from 之后算出接下来 count 次执行时间。 */
export function nextRuns(expr: string, count: number, from: Date = new Date()): Date[] {
  const f = parseCron(expr)
  const out: Date[] = []
  const d = new Date(from.getTime())
  d.setMilliseconds(0)
  d.setSeconds(d.getSeconds() + 1)

  let guard = 0
  const LIMIT = 300_000
  while (out.length < count && guard++ < LIMIT) {
    if (!f.mon.has(d.getMonth() + 1)) {
      d.setMonth(d.getMonth() + 1, 1)
      d.setHours(0, 0, 0, 0)
      continue
    }
    if (!dayMatches(f, d)) {
      d.setDate(d.getDate() + 1)
      d.setHours(0, 0, 0, 0)
      continue
    }
    if (!f.hour.has(d.getHours())) {
      d.setHours(d.getHours() + 1, 0, 0, 0)
      continue
    }
    if (!f.min.has(d.getMinutes())) {
      d.setMinutes(d.getMinutes() + 1, 0, 0)
      continue
    }
    if (!f.sec.has(d.getSeconds())) {
      d.setSeconds(d.getSeconds() + 1, 0)
      continue
    }
    out.push(new Date(d.getTime()))
    d.setSeconds(d.getSeconds() + 1)
  }
  if (out.length < count && guard >= LIMIT) {
    throw new Error('在可预见的时间内没有更多执行时刻（表达式可能永远不会触发，比如 2 月 30 日）')
  }
  return out
}
