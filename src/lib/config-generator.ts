/**
 * 配置生成器：从结构化配置文本解析出打包用的 key=value 配置。
 *
 * 解析规则（与 XKUtil 桌面端一致）：
 *   server      ← 正式环境接口 / 测试环境接口 / 标注「入口」的首个 URL，域名经 DNS 解析成 IP
 *   CRYPT_TYPE  ← 固定 AES
 *   REQUEST_KEY ← 中转服务器配置的 aes_key,aes_iv
 *   PACKAGE     ← 包名 / 真包名
 *   CWConfig    ← 后台配置的 package_key,sign_key,aes_key,aes_iv
 *   DEV_PCG     ← 假包名
 */

export interface Field {
  key: string
  label: string
  value: string
  ok: boolean
  /** 解析情况说明，缺字段或降级时给出原因 */
  note?: string
}

export interface GenerateResult {
  fields: Field[]
  output: string
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function indentOf(line: string) {
  return line.length - line.replace(/^\s+/, '').length
}

/**
 * 取出某个段落（形如「后台配置:」）下属的缩进块。
 * 按缩进切块而不是全文正则，避免某段缺字段时跨段取到别处的同名值。
 */
function sectionBlock(content: string, section: string): string | null {
  const lines = content.split('\n')
  const head = lines.findIndex((l) => new RegExp('^\\s*' + escapeRe(section) + '\\s*:').test(l))
  if (head < 0) return null

  const headIndent = indentOf(lines[head])
  const body: string[] = []
  for (let i = head + 1; i < lines.length; i++) {
    const line = lines[i]
    if (!line.trim()) continue
    if (indentOf(line) <= headIndent) break
    body.push(line)
  }
  return body.join('\n')
}

/** 在段落块里取 key 的值 */
function subValue(content: string, section: string, key: string): string | null {
  const block = sectionBlock(content, section)
  if (!block) return null
  const m = new RegExp('^\\s*' + escapeRe(key) + '\\s*:\\s*([^\\s#]+)', 'm').exec(block)
  return m ? m[1].trim() : null
}

/** 取顶层单行属性，如「包名: com.foo.bar」；可传多个别名，按顺序取首个命中的 */
function topValue(content: string, keys: string | string[]): string | null {
  for (const key of Array.isArray(keys) ? keys : [keys]) {
    const m = new RegExp('^\\s*' + escapeRe(key) + '\\s*:\\s*([^\\s#]+)', 'm').exec(content)
    if (m) return m[1].trim()
  }
  return null
}

/** 找出用于生成 server 的入口 URL */
export function findEntryUrl(content: string): { url: string; from: string } | null {
  for (const section of ['正式环境接口', '测试环境接口']) {
    const block = sectionBlock(content, section)
    if (!block) continue
    const m = /-\s*(https?:\/\/[^/\s#]+)/.exec(block)
    if (m) return { url: m[1], from: section }
  }
  // 兜底：任意一行标注了「入口」的 URL
  const m = /-\s*(https?:\/\/[^/\s#]+)[^\n]*入口/.exec(content)
  return m ? { url: m[1], from: '标注「入口」的行' } : null
}

/* ---------------- DNS over HTTPS ---------------- */

interface DohProvider {
  name: string
  url: (host: string) => string
  headers?: Record<string, string>
}

const PROVIDERS: DohProvider[] = [
  { name: '阿里 DNS', url: (h) => `https://dns.alidns.com/resolve?name=${encodeURIComponent(h)}&type=1` },
  {
    name: 'Cloudflare',
    url: (h) => `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(h)}&type=A`,
    headers: { accept: 'application/dns-json' },
  },
  { name: 'Google', url: (h) => `https://dns.google/resolve?name=${encodeURIComponent(h)}&type=A` },
]

interface DohAnswer {
  type?: number
  data?: string
}

/** 从主机名解析出 A 记录。只有主机名会离开浏览器，配置正文不参与请求。 */
export async function resolveIp(host: string): Promise<{ ip: string; via: string } | { error: string }> {
  const tried: string[] = []
  for (const p of PROVIDERS) {
    const ctl = new AbortController()
    const timer = window.setTimeout(() => ctl.abort(), 5000)
    try {
      const res = await fetch(p.url(host), { headers: p.headers, signal: ctl.signal })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json: unknown = await res.json()
      const answers = (json as { Answer?: DohAnswer[] }).Answer ?? []
      // 过滤掉 CNAME 等非 A 记录，只要真正的 IPv4
      const a = answers.find((x) => x.type === 1 && typeof x.data === 'string' && /^[\d.]+$/.test(x.data))
      if (a?.data) return { ip: a.data, via: p.name }
      tried.push(`${p.name}: 无 A 记录`)
    } catch (e) {
      tried.push(`${p.name}: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      window.clearTimeout(timer)
    }
  }
  return { error: `解析失败（${tried.join('；')}）` }
}

export function normalizeHost(input: string): string {
  return input
    .trim()
    .replace(/^[a-z]+:\/\//i, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '')
}

/* ---------------- 主流程 ---------------- */

export async function generateConfig(content: string, resolveServer: boolean): Promise<GenerateResult> {
  const fields: Field[] = []

  // 1. server
  const entry = findEntryUrl(content)
  if (!entry) {
    fields.push({ key: 'server', label: '入口域名 IP', value: '', ok: false, note: '没找到接口地址' })
  } else if (!resolveServer) {
    fields.push({
      key: 'server',
      label: '入口域名 IP',
      value: '',
      ok: false,
      note: `已关闭联网解析，入口域名为 ${normalizeHost(entry.url)}`,
    })
  } else {
    const host = normalizeHost(entry.url)
    const r = await resolveIp(host)
    if ('ip' in r) {
      fields.push({ key: 'server', label: '入口域名 IP', value: r.ip, ok: true, note: `${host} · 来自${entry.from} · ${r.via}` })
    } else {
      fields.push({ key: 'server', label: '入口域名 IP', value: '', ok: false, note: `${host} ${r.error}` })
    }
  }

  // 2. CRYPT_TYPE 固定值
  fields.push({ key: 'CRYPT_TYPE', label: '加密方式', value: 'AES', ok: true, note: '固定值' })

  // 3. REQUEST_KEY
  const midKey = subValue(content, '中转服务器配置', 'aes_key')
  const midIv = subValue(content, '中转服务器配置', 'aes_iv')
  if (midKey && midIv) {
    fields.push({ key: 'REQUEST_KEY', label: '中转 aes_key,aes_iv', value: `${midKey},${midIv}`, ok: true })
  } else {
    const missing = [!midKey && 'aes_key', !midIv && 'aes_iv'].filter(Boolean).join('、')
    fields.push({
      key: 'REQUEST_KEY',
      label: '中转 aes_key,aes_iv',
      value: '',
      ok: false,
      note: `中转服务器配置缺少 ${missing}`,
    })
  }

  // 4. PACKAGE ← 包名 / 真包名（真机配置常写「真包名」，与「假包名」成对）
  const pkg = topValue(content, ['包名', '真包名'])
  fields.push({ key: 'PACKAGE', label: '包名', value: pkg ?? '', ok: Boolean(pkg), note: pkg ? undefined : '没找到「包名/真包名」' })

  // 5. CWConfig
  const parts = [
    ['package_key', subValue(content, '后台配置', 'package_key')],
    ['sign_key', subValue(content, '后台配置', 'sign_key')],
    ['aes_key', subValue(content, '后台配置', 'aes_key')],
    ['aes_iv', subValue(content, '后台配置', 'aes_iv')],
  ] as const
  const missing = parts.filter(([, v]) => !v).map(([k]) => k)
  if (missing.length === parts.length) {
    fields.push({ key: 'CWConfig', label: '后台四件套', value: '', ok: false, note: '没找到「后台配置」' })
  } else {
    fields.push({
      key: 'CWConfig',
      label: '后台四件套',
      value: parts.map(([, v]) => v ?? '').join(','),
      ok: missing.length === 0,
      note: missing.length ? `缺少 ${missing.join('、')}，对应位置留空` : undefined,
    })
  }

  // 6. DEV_PCG
  const fake = topValue(content, '假包名')
  fields.push({
    key: 'DEV_PCG',
    label: '假包名',
    value: fake ?? '',
    ok: Boolean(fake),
    note: fake ? undefined : '没找到「假包名」',
  })

  const output = fields
    .filter((f) => f.value)
    .map((f) => `${f.key}=${f.value}`)
    .join('\n')

  return { fields, output }
}

export const SAMPLE_INPUT = `应用名: MyApp
包名: com.example.myapp
假包名: com.example.my.app
官网域名: example.com
app域名: app.example.com
app备用域名: backup.example.com
后台配置:
  package_key: pk_9f2c1a
  sign_key: sk_77b0de
  aes_key: 0123456789abcdef
  aes_iv: fedcba9876543210
中转服务器配置:
  aes_key: abcdef0123456789
  aes_iv: 9876543210fedcba
正式环境接口:
  - https://api.example.com/orderapi/    入口
  - https://api.example.com/objectquery/    安卓 H5
  - https://api.example.com/cdntempfiles/    静态资源`
