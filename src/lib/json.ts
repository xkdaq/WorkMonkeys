/** 把 JSON.parse 的报错翻译成「第几行第几列」。 */
export function describeJsonError(text: string, err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  const m = /position (\d+)/i.exec(msg)
  if (!m) return msg
  const pos = Math.min(Number(m[1]), text.length)
  const before = text.slice(0, pos)
  const line = before.split('\n').length
  const col = pos - before.lastIndexOf('\n')
  const lineText = text.split('\n')[line - 1] ?? ''
  const caret = ' '.repeat(Math.max(col - 1, 0)) + '^'
  return `${msg}\n→ 第 ${line} 行，第 ${col} 列\n${lineText}\n${caret}`
}

/** 递归按键名排序，数组顺序保持不变。 */
export function sortDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortDeep)
  if (value && typeof value === 'object') {
    const src = value as Record<string, unknown>
    const out: Record<string, unknown> = {}
    for (const k of Object.keys(src).sort()) out[k] = sortDeep(src[k])
    return out
  }
  return value
}

export const SAMPLE_JSON = `{
  "code": 0,
  "message": "ok",
  "data": {
    "userId": 10086,
    "nickname": "打工的猴子",
    "vip": true,
    "tags": ["android", "web"],
    "profile": { "city": "深圳", "since": "2019-04-01" }
  }
}`
