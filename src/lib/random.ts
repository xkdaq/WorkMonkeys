/**
 * 随机字符串生成。统一走 Web Crypto：Math.random 各引擎实现不同、也不保证均匀，
 * 拿它生成密码或 token 是实打实的安全问题；这里用 CSPRNG 加拒绝采样，消掉取模带来的偏差。
 */

/** 一次最多生成多少条 */
export const MAX_COUNT = 500
/** 单条长度上限 */
export const MAX_LENGTH = 1024

export const CHARSETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digit: '0123456789',
  // 刻意不含引号、反斜杠、空格和反引号：这些在 shell、JSON、YAML、CSV 里都要额外转义，
  // 生成的密码一旦写进配置文件就容易出事
  symbol: '!@#$%^&*()-_=+[]{};:,.?',
} as const

export type CharsetId = keyof typeof CHARSETS

/** 形近字符，肉眼分不清、手抄也容易错：零和大 O、一和小写 L、大写 i */
export const AMBIGUOUS = '0O1lI'

/** [0, bound) 内的均匀整数。落在 [bound, 2^bits) 就重取，保证每个值等概率。 */
function randomBelow(bound: number): number {
  if (bound <= 1) return 0
  const bits = 32 - Math.clz32(bound - 1)
  const mask = bits === 32 ? 0xffffffff : (1 << bits) - 1
  const buf = new Uint32Array(1)
  for (;;) {
    crypto.getRandomValues(buf)
    const v = buf[0] & mask
    if (v < bound) return v
  }
}

/** 闭区间 [min, max] 内的均匀整数 */
export function randomInt(min: number, max: number): number {
  return min + randomBelow(max - min + 1)
}

/**
 * 按码点拆分并去重。
 * 用码点数组而不是字符串下标，是因为「额外字符」里可能塞了 emoji，
 * 按 UTF-16 下标取字符会取到半个代理对，拼出乱码。
 */
function toChars(s: string, dropAmbiguous: boolean): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const c of s) {
    if (dropAmbiguous && AMBIGUOUS.includes(c)) continue
    if (seen.has(c)) continue
    seen.add(c)
    out.push(c)
  }
  return out
}

export interface StringOptions {
  length: number
  count: number
  picked: CharsetId[]
  /** 额外字符：全不勾时它就是完整的自定义字符集 */
  extra: string
  noAmbiguous: boolean
  /** 每一类字符至少出现一次，用来满足「必须含大小写和数字」这类密码规则 */
  requireEach: boolean
}

/** 选中的每类字符各自成组（requireEach 要按组保底），再合并去重成总字符池 */
export function buildPool(picked: CharsetId[], extra: string, noAmbiguous: boolean) {
  const groups = picked
    .map((id) => toChars(CHARSETS[id], noAmbiguous))
    .filter((g) => g.length > 0)
  const extraChars = toChars(extra, noAmbiguous)
  if (extraChars.length) groups.push(extraChars)
  return { groups, pool: toChars(groups.flat().join(''), false) }
}

/** 强度估算：pool^length 取对数。只是个参考量级，前提是取值本身不可预测。 */
export function entropyBits(poolSize: number, length: number): number {
  return poolSize > 1 ? Math.round(length * Math.log2(poolSize)) : 0
}

function one(pool: string[], groups: string[][], length: number, requireEach: boolean): string {
  const pick = (arr: string[]) => arr[randomBelow(arr.length)]
  if (!requireEach) return Array.from({ length }, () => pick(pool)).join('')

  // 先给每一类留一个名额，剩下的从总池子里填，最后洗牌打散 ——
  // 不洗的话必含字符永远排在开头，等于泄露了格式
  const chars = groups.map(pick)
  while (chars.length < length) chars.push(pick(pool))
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomBelow(i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

export function randomStrings(o: StringOptions): string[] {
  const { groups, pool } = buildPool(o.picked, o.extra, o.noAmbiguous)
  if (!pool.length) throw new Error('至少勾一种字符，或者在「额外字符」里填点东西')
  if (o.requireEach && o.length < groups.length) {
    throw new Error(`要求每类字符都出现，长度至少 ${groups.length} 位`)
  }
  return Array.from({ length: o.count }, () => one(pool, groups, o.length, o.requireEach))
}
