/**
 * 配置生成器：从配置文本解析出打包用的 key=value 配置。
 *
 * 输出（与 XKUtil 桌面端一致，固定不变）：
 *   server      ← 正式环境接口 / 测试环境接口 / 标注「入口」的 URL，域名经 DNS 解析成 IP
 *   CRYPT_TYPE  ← 固定 AES
 *   REQUEST_KEY ← 中转服务器配置的 aes_key,aes_iv
 *   PACKAGE     ← 包名 / 真包名
 *   CWConfig    ← 后台配置的 package_key,sign_key,aes_key,aes_iv
 *   DEV_PCG     ← 假包名
 *
 * 输入尽量宽松，因为配置文本多半是从聊天记录、表格里复制来的：
 *   - 中文冒号、全角空格、等号、Tab 分隔都认
 *   - 段落可以缩进也可以不缩进，段落标题后面直接跟内容也行
 *   - 接口地址可以是「- https://…」列表，也可以一行并排几个、不带「-」、不带 https://
 *   - 只给了一部分照样出结果；后台 / 中转的密钥缺了可以自动生成
 */

import { randomStrings } from './random'

export type FieldStatus = 'ok' | 'generated' | 'warn' | 'missing'

export interface Field {
  key: string
  label: string
  value: string
  status: FieldStatus
  /** 解析情况说明：缺字段、自动生成、格式可疑时给出原因 */
  note?: string
}

export interface GenerateResult {
  fields: Field[]
  output: string
}

/* ---------------- 密钥自动生成 ---------------- */

export const AES_KEY_LENGTHS = [16, 24, 32] as const
export type AesKeyLength = (typeof AES_KEY_LENGTHS)[number]

const BACKEND_KEYS = ['package_key', 'sign_key', 'aes_key', 'aes_iv'] as const
const RELAY_KEYS = ['aes_key', 'aes_iv'] as const
type SubKey = (typeof BACKEND_KEYS)[number]
type KeyBag = Partial<Record<SubKey, string>>

export interface GeneratedKeys {
  backend: Record<SubKey, string>
  relay: Record<SubKey, string>
}

/** 除了 aes_key 按选择的长度，其余（package_key、sign_key、aes_iv）一律 16 位 */
const DEFAULT_LENGTH = 16

function randomKey(): string {
  return randomStrings({
    length: 32,
    count: 1,
    picked: ['lower', 'upper', 'digit'],
    extra: '',
    noAmbiguous: false,
    requireEach: false,
  })[0]
}

/**
 * 一次备好整组 32 位随机串，用的时候再按长度截取。
 * 这样切换 aes_key 长度不会把整组密钥换掉，反复点「生成」也拿到同一组，
 * 只有用户主动点「换一组」才会变 —— 密钥要同步给后台，不能每次都变。
 */
export function makeKeys(): GeneratedKeys {
  const bag = () => ({ package_key: randomKey(), sign_key: randomKey(), aes_key: randomKey(), aes_iv: randomKey() })
  return { backend: bag(), relay: bag() }
}

function generatedValue(keys: Record<SubKey, string>, name: SubKey, aesKeyLength: AesKeyLength) {
  return keys[name].slice(0, name === 'aes_key' ? aesKeyLength : DEFAULT_LENGTH)
}

/* ---------------- 文本归一化 ---------------- */

function normalize(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[​-‍﻿]/g, '')
    .replace(/\t/g, '  ')
    .replace(/[　 ]/g, ' ')
    .replace(/[：﹕]/g, ':')
    .replace(/＝/g, '=')
    .replace(/[，、]/g, ',')
    .replace(/；/g, ';')
    .replace(/[“”＂]/g, '"')
    .replace(/[‘’＇]/g, "'")
}

function indentOf(line: string) {
  return line.length - line.replace(/^\s+/, '').length
}

/** 去掉行首的列表符号、编号、括号，「- 」「1. 」「一、」「【后台配置】」都当作普通行 */
function stripMarker(line: string) {
  return line
    .replace(/^[\s\-–—*•·#>]+/, '')
    .replace(/^(?:\d{1,2}[.)）]|[一二三四五六七八九十]+[,.])\s*/, '')
    .replace(/^[【[（(<《]\s*/, '')
}

/* ---------------- 段落 ---------------- */

type SectionId = 'backend' | 'relay' | 'prod' | 'test'

const SECTION_NAMES: Record<SectionId, string> = {
  backend: '后台配置',
  relay: '中转服务器配置',
  prod: '正式环境接口',
  test: '测试环境接口',
}

/** 段落标题的各种写法，按长度倒序匹配，避免「中转」抢先吃掉「中转服务器配置」 */
const SECTION_ALIASES: Array<[SectionId, string]> = (
  [
    ['relay', ['中转服务器配置', '中转服务配置', '中转服务器', '中转配置', '中转']],
    ['backend', ['后台配置', '后端配置', '后台']],
    ['prod', ['正式环境接口', '正式环境地址', '生产环境接口', '线上环境接口', '正式接口', '线上接口', '正式环境', '生产环境', '线上环境']],
    ['test', ['测试环境接口', '测试环境地址', '测试接口', '测试环境']],
  ] as const
)
  .flatMap(([id, names]) => names.map((n): [SectionId, string] => [id, n]))
  .sort((a, b) => b[1].length - a[1].length)

/** 顶层单值属性的行，遇到它说明上一个段落已经结束（不缩进的写法全靠它断段） */
const TOP_KEY_RE =
  /^(?:应用名称?|app\s*名称?|真包名|假包名|马甲包名?|包名|package[\s_-]?name|官网域名|官网|app\s*备用域名|app\s*域名|备用域名|域名)\s*[:=]?/i

function matchHeader(line: string): { id: SectionId; rest: string } | null {
  const s = stripMarker(line)
  for (const [id, name] of SECTION_ALIASES) {
    if (!s.startsWith(name)) continue
    const rest = s
      .slice(name.length)
      .replace(/^\s*[】\]）)>》]?\s*/, '')
      .replace(/^[:=]\s*/, '')
    return { id, rest }
  }
  return null
}

/* ---------------- 键值与 URL 提取 ---------------- */

/**
 * package_key / sign_key / aes_key / aes_iv（以及单写的 iv），大小写、下划线、空格、驼峰都认。
 * 值只取可见 ASCII：遇到中文（比如后面跟的「（16位）」备注）、引号、逗号、分号就停。
 */
const KEY_RE =
  /(?<![A-Za-z0-9_])(package[\s_-]?key|sign[\s_-]?key|aes[\s_-]?key|aes[\s_-]?iv|iv)(?:\s*[:=]\s*|\s+)["'`]?([^\s"'`,;\u0080-￿]+)/gi

function canonKey(k: string): SubKey {
  const s = k.toLowerCase().replace(/[\s_-]/g, '')
  if (s === 'packagekey') return 'package_key'
  if (s === 'signkey') return 'sign_key'
  if (s === 'aeskey') return 'aes_key'
  return 'aes_iv'
}

function extractKeys(text: string): Array<{ name: SubKey; value: string }> {
  return [...text.matchAll(KEY_RE)].map((m) => ({ name: canonKey(m[1]), value: m[2] }))
}

/** 带不带 https:// 都认；也认裸 IP。前面不能紧贴字母数字，免得从单词中间截出半个域名 */
const URL_RE =
  /(?<![\w.@/])(?:https?:\/\/)?(?:\d{1,3}(?:\.\d{1,3}){3}|(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,})(?::\d+)?(?:\/[\w\-.~%/?#=&+@!:]*)?/gi

const SCHEME_RE = /^https?:\/\//i

interface UrlItem {
  url: string
  host: string
  /** 这个 URL 前后的说明文字，用来找「入口」标注 */
  note: string
}

/** 说明文字去掉首尾的列表符号和分隔符，回填时才不会写出「-   入口,」这种东西 */
function cleanNote(s: string) {
  return s
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;:|/\-–—*•·]+|[\s,;:|/\-–—*•·]+$/g, '')
}

/** 一行里可能并排好几个 URL，每个 URL 的说明取到下一个 URL 之前 */
function extractUrls(text: string): UrlItem[] {
  const ms = [...text.matchAll(URL_RE)]
  return ms.map((m, i) => {
    const start = m.index ?? 0
    const end = start + m[0].length
    const next = ms[i + 1]?.index ?? text.length
    const before = i === 0 ? text.slice(0, start) : ''
    return { url: m[0], host: normalizeHost(m[0]), note: cleanNote(`${before} ${text.slice(end, next)}`) }
  })
}

/** 只用来回填的顶层属性，不参与 key=value 输出 */
type InfoField = 'appName' | 'site' | 'appDomain' | 'backupDomain'

const INFO_FIELDS: Array<[InfoField, RegExp]> = [
  // 应用名可能带空格（「Viento Favor」），取到行尾
  ['appName', /^(?:应用名称?|app\s*名称?)\s*[:=]?\s*(.*)$/i],
  ['site', /^官网(?:域名)?\s*[:=]?\s*(\S*)/],
  ['backupDomain', /^(?:app\s*)?备用域名\s*[:=]?\s*(\S*)/i],
  ['appDomain', /^app\s*域名\s*[:=]?\s*(\S*)/i],
]

const PKG_VALUE = '([A-Za-z][\\w]*(?:\\.[A-Za-z_][\\w]*)+)'
const PKG_RE = new RegExp(`(?<![真假甲])(?:包名|package[\\s_-]?name)\\s*[:=]?\\s*${PKG_VALUE}`, 'i')
const REAL_PKG_RE = new RegExp(`真包名\\s*[:=]?\\s*${PKG_VALUE}`)
const FAKE_PKG_RE = new RegExp(`(?:假包名|马甲包名?|dev[\\s_-]?pcg)\\s*[:=]?\\s*${PKG_VALUE}`, 'i')

/* ---------------- 解析 ---------------- */

export interface ParsedConfig {
  pkg: string | null
  fakePkg: string | null
  info: Partial<Record<InfoField, string>>
  /** 第一条可识别内容之前的行，通常是「新增 XX 包」这种标题，回填时原样保留在最前面 */
  prelude: string[]
  backend: KeyBag
  relay: KeyBag
  urls: Record<'prod' | 'test', UrlItem[]>
  /** 任意位置标了「入口」的 URL */
  entryMarked: UrlItem[]
  /** 不在接口段落里、也不是域名属性行的 http(s) URL，最后的兜底 */
  looseUrls: UrlItem[]
  /** 没写「后台配置」标题，靠 package_key / sign_key 推断出的后台段 */
  backendImplicit: boolean
  /** 没写「中转服务器配置」标题，靠第二组 aes_key / aes_iv 推断出的中转段 */
  relayImplicit: boolean
  /** 出现在任何段落之外、没法判断归属的 aes_key / aes_iv */
  orphanAes: boolean
}

interface Section {
  id: SectionId
  implicit: boolean
  indent: number
  /** 段落正文第一行的缩进；比标题缩进深就按缩进断段，否则只靠下一个标题 / 顶层属性断段 */
  bodyIndent: number | null
}

export function parseConfig(content: string): ParsedConfig {
  const text = normalize(content)
  const out: ParsedConfig = {
    pkg: PKG_RE.exec(text)?.[1] ?? REAL_PKG_RE.exec(text)?.[1] ?? null,
    fakePkg: FAKE_PKG_RE.exec(text)?.[1] ?? null,
    info: {},
    prelude: [],
    backend: {},
    relay: {},
    urls: { prod: [], test: [] },
    entryMarked: [],
    looseUrls: [],
    backendImplicit: false,
    relayImplicit: false,
    orphanAes: false,
  }

  function consume(sec: Section, chunk: string) {
    if (sec.id === 'prod' || sec.id === 'test') {
      out.urls[sec.id].push(...extractUrls(chunk))
      return
    }
    for (const { name, value } of extractKeys(chunk)) {
      // 没写标题时，后台段里第二次出现的 aes_key / aes_iv 大概率是中转的那组
      if (sec.implicit && sec.id === 'backend' && out.backend[name] !== undefined && name.startsWith('aes_')) {
        sec.id = 'relay'
        out.relayImplicit = true
      }
      if (sec.id === 'relay' && !(RELAY_KEYS as readonly string[]).includes(name)) continue
      const bag = sec.id === 'backend' ? out.backend : out.relay
      // 同名 key 以第一次出现的为准
      if (bag[name] === undefined) bag[name] = value
    }
  }

  let cur: Section | null = null
  let seen = false
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    const indent = indentOf(line)
    const plain = stripMarker(line)
    const header = matchHeader(line)
    const isTop = !header && TOP_KEY_RE.test(plain)

    if (!seen) {
      if (header || isTop || extractKeys(line).length || extractUrls(line).length) seen = true
      else {
        out.prelude.push(line.trim())
        continue
      }
    }

    if (line.includes('入口')) out.entryMarked.push(...extractUrls(line))

    if (header) {
      cur = { id: header.id, implicit: false, indent, bodyIndent: null }
      if (header.rest) consume(cur, header.rest)
      continue
    }

    if (isTop) {
      cur = null
      for (const [id, re] of INFO_FIELDS) {
        const m = re.exec(plain)
        if (!m) continue
        const v = m[1].trim()
        if (v && out.info[id] === undefined) out.info[id] = v
        break
      }
      continue
    }

    if (cur && !cur.implicit) {
      if (cur.bodyIndent === null) cur.bodyIndent = indent
      else if (cur.bodyIndent > cur.indent && indent <= cur.indent) cur = null
    }

    if (!cur) {
      const keys = extractKeys(line)
      if (keys.some((k) => k.name === 'package_key' || k.name === 'sign_key')) {
        cur = { id: 'backend', implicit: true, indent, bodyIndent: null }
        out.backendImplicit = true
      } else {
        if (keys.length) out.orphanAes = true
        out.looseUrls.push(...extractUrls(line).filter((u) => SCHEME_RE.test(u.url)))
        continue
      }
    }

    consume(cur, line)
  }

  return out
}

interface Entry extends UrlItem {
  from: string
  /** 不是从接口段落里取的，只是文中碰巧出现的 URL */
  guessed?: boolean
}

/** 找出用于生成 server 的入口 URL */
export function findEntry(p: ParsedConfig): Entry | null {
  for (const id of ['prod', 'test'] as const) {
    const items = p.urls[id]
    if (!items.length) continue
    const marked = items.find((u) => u.note.includes('入口'))
    return marked
      ? { ...marked, from: `${SECTION_NAMES[id]}里标「入口」的地址` }
      : { ...items[0], from: `${SECTION_NAMES[id]}的第一个地址` }
  }
  if (p.entryMarked.length) return { ...p.entryMarked[0], from: '标注「入口」的行' }
  if (p.looseUrls.length) return { ...p.looseUrls[0], from: '文中第一个 URL（没找到接口段落）', guessed: true }
  return null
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

export type ResolveResult = { ip: string; via: string } | { error: string }

/** 从主机名解析出 A 记录。只有主机名会离开浏览器，配置正文不参与请求。 */
export async function resolveIp(host: string): Promise<ResolveResult> {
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
    .toLowerCase()
}

const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/

/* ---------------- 主流程 ---------------- */

export interface GenerateOptions {
  /** 入口域名是否联网解析成 IP */
  resolveServer: boolean
  /** 后台 / 中转的密钥缺了是否自动生成 */
  autoGenerate: boolean
  /** 自动生成的 aes_key 长度，其余固定 16 位 */
  aesKeyLength: AesKeyLength
  /** 预先备好的随机密钥，见 makeKeys */
  keys: GeneratedKeys
  /** 可替换的解析函数，页面里用它加缓存，避免改个选项就重新查一次 DNS */
  resolve?: (host: string) => Promise<ResolveResult>
}

function lengthWarning(name: SubKey, v: string): string | null {
  if (name === 'aes_key' && !(AES_KEY_LENGTHS as readonly number[]).includes(v.length)) {
    return `aes_key 是 ${v.length} 位，AES 要求 16/24/32 位`
  }
  if (name === 'aes_iv' && v.length !== 16) return `aes_iv 是 ${v.length} 位，AES 要求 16 位`
  return null
}

/** 后台四件套 / 中转两件套：取到的用原值，缺的按需自动生成，逗号拼接 */
function keyGroup(
  key: string,
  label: string,
  names: readonly SubKey[],
  parsed: KeyBag,
  generated: Record<SubKey, string>,
  o: GenerateOptions,
  section: string,
  extraNotes: string[],
): Field {
  const values: string[] = []
  const gen: string[] = []
  const miss: string[] = []
  const warns: string[] = []
  for (const n of names) {
    const v = parsed[n]
    if (v) {
      values.push(v)
      const w = lengthWarning(n, v)
      if (w) warns.push(w)
    } else if (o.autoGenerate) {
      values.push(generatedValue(generated, n, o.aesKeyLength))
      gen.push(n === 'aes_key' ? `aes_key（${o.aesKeyLength} 位）` : n)
    } else {
      values.push('')
      miss.push(n)
    }
  }

  if (miss.length === names.length) {
    return { key, label, value: '', status: 'missing', note: `没找到「${section}」，打开「密钥缺失时自动生成」可补上` }
  }

  const notes = [...extraNotes]
  if (gen.length === names.length) notes.push(`没找到「${section}」，已全部自动生成`)
  else if (gen.length) notes.push(`${gen.join('、')} 自动生成`)
  if (miss.length) notes.push(`缺少 ${miss.join('、')}，对应位置留空`)
  notes.push(...warns)

  const status: FieldStatus = miss.length ? 'missing' : warns.length ? 'warn' : gen.length ? 'generated' : 'ok'
  return { key, label, value: values.join(','), status, note: notes.join('；') || undefined }
}

export async function generateConfig(content: string, o: GenerateOptions): Promise<GenerateResult> {
  const p = parseConfig(content)
  const fields: Field[] = []
  const resolve = o.resolve ?? resolveIp

  // 1. server
  const entry = findEntry(p)
  const serverLabel = '入口域名 IP'
  if (!entry) {
    fields.push({
      key: 'server',
      label: serverLabel,
      value: '',
      status: 'missing',
      note: '没找到接口地址（正式 / 测试环境接口，或标了「入口」的 URL）',
    })
  } else if (IPV4_RE.test(entry.host)) {
    fields.push({ key: 'server', label: serverLabel, value: entry.host, status: entry.guessed ? 'warn' : 'ok', note: `来自${entry.from}，本身就是 IP` })
  } else if (!o.resolveServer) {
    fields.push({
      key: 'server',
      label: serverLabel,
      value: '',
      status: 'missing',
      note: `已关闭联网解析，入口域名为 ${entry.host}（${entry.from}）`,
    })
  } else {
    const r = await resolve(entry.host)
    if ('ip' in r) {
      fields.push({
        key: 'server',
        label: serverLabel,
        value: r.ip,
        status: entry.guessed ? 'warn' : 'ok',
        note: `${entry.host} · 来自${entry.from} · ${r.via}`,
      })
    } else {
      fields.push({ key: 'server', label: serverLabel, value: '', status: 'missing', note: `${entry.host} ${r.error}` })
    }
  }

  // 2. CRYPT_TYPE 固定值
  fields.push({ key: 'CRYPT_TYPE', label: '加密方式', value: 'AES', status: 'ok', note: '固定值' })

  const orphan = p.orphanAes ? ['文中有不在任何段落下的 aes_key / aes_iv，分不清归属，已忽略'] : []

  // 3. REQUEST_KEY
  fields.push(
    keyGroup(
      'REQUEST_KEY',
      '中转 aes_key,aes_iv',
      RELAY_KEYS,
      p.relay,
      o.keys.relay,
      o,
      SECTION_NAMES.relay,
      [...(p.relayImplicit ? ['没写「中转服务器配置」标题，第二组 aes_key / aes_iv 按中转处理'] : []), ...(p.relay.aes_key && p.relay.aes_iv ? [] : orphan)],
    ),
  )

  // 4. PACKAGE ← 包名 / 真包名（真机配置常写「真包名」，与「假包名」成对）
  fields.push({
    key: 'PACKAGE',
    label: '包名',
    value: p.pkg ?? '',
    status: p.pkg ? 'ok' : 'missing',
    note: p.pkg ? undefined : '没找到「包名 / 真包名」',
  })

  // 5. CWConfig
  fields.push(
    keyGroup(
      'CWConfig',
      '后台四件套',
      BACKEND_KEYS,
      p.backend,
      o.keys.backend,
      o,
      SECTION_NAMES.backend,
      [
        ...(p.backendImplicit ? ['没写「后台配置」标题，按 package_key / sign_key 所在位置推断'] : []),
        ...(p.backend.aes_key && p.backend.aes_iv ? [] : orphan),
      ],
    ),
  )

  // 6. DEV_PCG
  fields.push({
    key: 'DEV_PCG',
    label: '假包名',
    value: p.fakePkg ?? '',
    status: p.fakePkg ? 'ok' : 'missing',
    note: p.fakePkg ? undefined : '没找到「假包名」',
  })

  const output = fields
    .filter((f) => f.value)
    .map((f) => `${f.key}=${f.value}`)
    .join('\n')

  return { fields, output }
}

/* ---------------- 按示例格式回填 ---------------- */

export type FormatOptions = Pick<GenerateOptions, 'autoGenerate' | 'aesKeyLength' | 'keys'>

/** 取到的用原值，缺的按选项自动生成或留空 —— 和 generateConfig 输出的是同一组值 */
function fillKeys(names: readonly SubKey[], parsed: KeyBag, generated: Record<SubKey, string>, o: FormatOptions) {
  return names.map((n): [SubKey, string] => [
    n,
    parsed[n] ?? (o.autoGenerate ? generatedValue(generated, n, o.aesKeyLength) : ''),
  ])
}

/**
 * 把解析结果按标准格式重新排一遍（顶层属性 → 后台配置 → 中转服务器配置 → 接口，段内缩进两格）：密钥补齐，缺的属性留空占位，方便直接发给后台核对。
 * 回填后的文本再拿去生成，结果和回填前一致。
 */
export function formatConfig(content: string, o: FormatOptions): string {
  const p = parseConfig(content)
  const lines: string[] = [...p.prelude]
  const kv = (label: string, v: string | null | undefined, indent = '') => lines.push(`${indent}${label}: ${v ?? ''}`.trimEnd())
  const urlLine = (u: UrlItem) => lines.push(`  - ${u.url}${u.note ? `    ${u.note}` : ''}`)
  const dedupe = (items: UrlItem[]) => items.filter((u, i) => items.findIndex((x) => x.url === u.url) === i)

  kv('应用名', p.info.appName)
  kv('包名', p.pkg)
  kv('假包名', p.fakePkg)
  kv('官网域名', p.info.site)
  kv('app域名', p.info.appDomain)
  kv('app备用域名', p.info.backupDomain)

  lines.push('后台配置:')
  for (const [n, v] of fillKeys(BACKEND_KEYS, p.backend, o.keys.backend, o)) kv(n, v, '  ')
  lines.push('中转服务器配置:')
  for (const [n, v] of fillKeys(RELAY_KEYS, p.relay, o.keys.relay, o)) kv(n, v, '  ')

  // 没有接口段落、入口是从别处找到的：放进正式环境接口并标上「入口」，回填后再生成还能找到它
  let prod = dedupe(p.urls.prod)
  const test = dedupe(p.urls.test)
  if (!prod.length && !test.length) {
    const entry = findEntry(p)
    if (entry) {
      const note = entry.note.includes('入口') ? entry.note : cleanNote(`入口 ${entry.note}`)
      prod = [{ ...entry, note }]
    }
  }
  lines.push('正式环境接口:')
  prod.forEach(urlLine)
  if (test.length) {
    lines.push('测试环境接口:')
    test.forEach(urlLine)
  }

  return lines.join('\n')
}
