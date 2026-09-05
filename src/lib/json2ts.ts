/** 从 JSON 样本推导 TypeScript 类型定义。 */

type Node =
  | { kind: 'prim'; names: Set<string> }
  | { kind: 'array'; item: Node | null }
  | { kind: 'object'; fields: Map<string, { node: Node; optional: boolean }> }

function prim(name: string): Node {
  return { kind: 'prim', names: new Set([name]) }
}

function infer(v: unknown): Node {
  if (v === null) return prim('null')
  if (Array.isArray(v)) {
    let item: Node | null = null
    for (const el of v) item = item ? merge(item, infer(el)) : infer(el)
    return { kind: 'array', item }
  }
  if (typeof v === 'object') {
    const fields = new Map<string, { node: Node; optional: boolean }>()
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      fields.set(k, { node: infer(val), optional: false })
    }
    return { kind: 'object', fields }
  }
  return prim(typeof v)
}

function merge(a: Node, b: Node): Node {
  if (a.kind === 'object' && b.kind === 'object') {
    const fields = new Map(a.fields)
    for (const [k, bf] of b.fields) {
      const af = fields.get(k)
      fields.set(k, af ? { node: merge(af.node, bf.node), optional: af.optional } : { node: bf.node, optional: true })
    }
    // a 有、b 没有的键 → 可选
    for (const [k, af] of fields) if (!b.fields.has(k) && a.fields.has(k)) fields.set(k, { ...af, optional: true })
    return { kind: 'object', fields }
  }
  if (a.kind === 'array' && b.kind === 'array') {
    const item = a.item && b.item ? merge(a.item, b.item) : (a.item ?? b.item)
    return { kind: 'array', item }
  }
  if (a.kind === 'prim' && b.kind === 'prim') {
    return { kind: 'prim', names: new Set([...a.names, ...b.names]) }
  }
  // 结构冲突（同一位置某处是对象、某处是数组或标量）→ 退化成 any
  return { kind: 'prim', names: new Set(['any']) }
}

export interface Json2TsOptions {
  rootName: string
  /** 'interface' 生成具名 interface，'type' 生成 type 别名 */
  style: 'interface' | 'type'
  /** null 值是否用 `| null` 表示，否则退化成 any */
  keepNull: boolean
  /** 是否加 export */
  exported: boolean
}

function pascal(s: string): string {
  const cleaned = s.replace(/[^A-Za-z0-9]+/g, ' ').trim()
  if (!cleaned) return 'Item'
  return cleaned
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('')
}

function singular(s: string): string {
  if (/ies$/i.test(s)) return s.slice(0, -3) + 'y'
  if (/(s|es)$/i.test(s) && !/ss$/i.test(s)) return s.replace(/e?s$/i, '')
  return s
}

const SAFE_KEY = /^[A-Za-z_$][A-Za-z0-9_$]*$/

/** 渲染类型引用，同时把遇到的对象登记为待生成的具名类型。 */
function render(
  node: Node,
  nameHint: string,
  registry: Map<string, string>,
  lines: string[],
  opts?: Json2TsOptions,
): string {
  switch (node.kind) {
    case 'prim': {
      const names = [...node.names].map((n) => (n === 'null' && !(opts?.keepNull ?? true) ? 'any' : n))
      const uniq = [...new Set(names)]
      return uniq.length ? uniq.join(' | ') : 'any'
    }
    case 'array': {
      if (!node.item) return 'unknown[]'
      const inner = render(node.item, singular(nameHint), registry, lines, opts)
      return /[|&\s]/.test(inner) ? `Array<${inner}>` : `${inner}[]`
    }
    case 'object': {
      const typeName = uniqueName(pascal(nameHint || 'Item'), registry)
      registry.set(typeName, '')
      const body: string[] = []
      for (const [k, f] of node.fields) {
        const key = SAFE_KEY.test(k) ? k : JSON.stringify(k)
        const t = render(f.node, k, registry, lines, opts)
        body.push(`  ${key}${f.optional ? '?' : ''}: ${t}`)
      }
      const head = opts?.style === 'type' ? `type ${typeName} = {` : `interface ${typeName} {`
      const prefix = opts?.exported ? 'export ' : ''
      lines.push(`${prefix}${head}\n${body.join('\n')}\n}`)
      return typeName
    }
  }
}

function uniqueName(base: string, registry: Map<string, string>): string {
  if (!registry.has(base)) return base
  let i = 2
  while (registry.has(`${base}${i}`)) i++
  return `${base}${i}`
}

export function jsonToTs(value: unknown, opts: Json2TsOptions): string {
  const node = infer(value)
  const registry = new Map<string, string>()
  const lines: string[] = []
  const root = render(node, opts.rootName, registry, lines, opts)
  if (node.kind !== 'object') {
    const prefix = opts.exported ? 'export ' : ''
    lines.push(`${prefix}type ${pascal(opts.rootName)} = ${root}`)
  }
  // interface 声明会提升，把根类型放最前面更好读
  return lines.reverse().join('\n\n') + '\n'
}
