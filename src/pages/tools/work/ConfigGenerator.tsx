import { useCallback, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Check, CloudUpload, Globe, Play, RefreshCw, Sparkles, TriangleAlert, Undo2, WandSparkles, X } from 'lucide-react'
import ToolShell from '../../../components/ToolShell'
import {
  Alert,
  Button,
  ClearButton,
  CopyButton,
  DownloadButton,
  Input,
  Panel,
  TextArea,
  Toolbar,
  cx,
} from '../../../components/ui'
import {
  AES_KEY_LENGTHS,
  formatConfig,
  generateConfig,
  makeKeys,
  normalizeHost,
  parseConfig,
  resolveIp,
} from '../../../lib/config-generator'
import type { AesKeyLength, Field, FieldStatus, GenerateOptions, ResolveResult } from '../../../lib/config-generator'
import { StoreError, loadToken, putConfig, saveToken } from '../../../lib/config-store'
import ConfigArchive from './ConfigArchive'

const AES_LEN_KEY = 'wm-config-aes-key-length'

function loadAesLength(): AesKeyLength {
  try {
    const n = Number(localStorage.getItem(AES_LEN_KEY))
    return (AES_KEY_LENGTHS as readonly number[]).includes(n) ? (n as AesKeyLength) : 16
  } catch {
    return 16
  }
}

function saveAesLength(n: AesKeyLength) {
  try {
    localStorage.setItem(AES_LEN_KEY, String(n))
  } catch {
    /* 隐私模式下忽略 */
  }
}

const STATUS_ICON: Record<FieldStatus, ReactNode> = {
  ok: <Check size={14} className="text-ok" />,
  generated: <Sparkles size={14} className="text-brand" />,
  warn: <TriangleAlert size={14} className="text-warn" />,
  missing: <X size={14} className="text-warn" />,
}

/** 带标签的紧凑分段选择：标签和选项收在同一个胶囊里，和按钮一样高，一行能排下好几个 */
function Choice<T extends string>({
  label,
  title,
  value,
  options,
  onChange,
  disabled = false,
}: {
  label: ReactNode
  title?: string
  value: T
  options: Array<{ value: T; label: ReactNode }>
  onChange: (v: T) => void
  disabled?: boolean
}) {
  return (
    <div
      title={title}
      className={cx(
        'inline-flex h-9 items-stretch rounded-lg border border-line bg-surface-2 p-0.5',
        disabled && 'pointer-events-none opacity-45',
      )}
    >
      <span className="flex items-center px-2 text-xs text-muted select-none">{label}</span>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx(
            'cursor-pointer rounded-md px-2.5 text-xs font-medium transition-colors',
            value === o.value ? 'bg-brand text-brand-fg' : 'text-muted hover:text-fg',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export default function ConfigGenerator() {
  const [input, setInput] = useState('')
  const [fields, setFields] = useState<Field[] | null>(null)
  const [output, setOutput] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [resolveServer, setResolveServer] = useState(true)
  const [autoGenerate, setAutoGenerate] = useState(true)
  const [aesKeyLength, setAesKeyLength] = useState<AesKeyLength>(loadAesLength)
  // 自动生成的密钥整组保留，改选项、重复点生成都不变，只有点「换一组」才重抽
  const [keys, setKeys] = useState(makeKeys)
  // 回填前的原文，用于撤销；只在回填后文本没再改动过时提供撤销，避免把之后的手动修改一起撤掉
  const [undo, setUndo] = useState<{ before: string; after: string } | null>(null)
  const canUndo = undo !== null && undo.after === input
  // 同一个域名只查一次 DNS：改个选项就重新生成时不必再联网
  const dnsCache = useRef(new Map<string, ResolveResult>())
  // DNS 慢的时候连点几次，只认最后一次的结果
  const runId = useRef(0)
  // 存档口令记在本机浏览器里，在下方「服务器存档」里输入
  const [token, setTokenState] = useState(loadToken)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [archiveTick, setArchiveTick] = useState(0)
  const archiveRef = useRef<HTMLDivElement>(null)
  const setToken = useCallback((t: string) => {
    saveToken(t)
    setTokenState(t)
  }, [])
  // 自动生成的密钥跟着包名走：同一个包反复生成、回填、保存都是同一组，换了一个包就换一组，
  // 免得两个 App 用上同一套密钥
  const keysOwner = useRef<string | null>(null)

  function keysFor(text: string) {
    const pkg = parseConfig(text).pkg
    if (pkg && keysOwner.current && pkg !== keysOwner.current) {
      const k = makeKeys()
      setKeys(k)
      keysOwner.current = pkg
      return k
    }
    if (pkg) keysOwner.current = pkg
    return keys
  }

  async function cachedResolve(host: string): Promise<ResolveResult> {
    const hit = dnsCache.current.get(host)
    if (hit) return hit
    const r = await resolveIp(host)
    if ('ip' in r) dnsCache.current.set(host, r)
    return r
  }

  async function run(over: Partial<GenerateOptions> = {}, text = input) {
    if (!text.trim()) {
      setErr('先粘贴配置文本')
      return
    }
    const id = ++runId.current
    const k = over.keys ?? keysFor(text)
    setErr('')
    setBusy(true)
    try {
      const r = await generateConfig(text, {
        resolveServer,
        autoGenerate,
        aesKeyLength,
        resolve: cachedResolve,
        ...over,
        keys: k,
      })
      if (id !== runId.current) return
      setFields(r.fields)
      setOutput(r.output)
    } catch (e) {
      if (id === runId.current) setErr(e instanceof Error ? e.message : String(e))
    } finally {
      if (id === runId.current) setBusy(false)
    }
  }

  /** 按示例格式重排配置文本，缺的密钥用和结果里同一组值补上 */
  function backfill() {
    if (!input.trim()) {
      setErr('先粘贴配置文本')
      return
    }
    const after = formatConfig(input, { autoGenerate, aesKeyLength, keys: keysFor(input) })
    setUndo({ before: canUndo ? undo.before : input, after })
    setInput(after)
    setNotice('')
  }

  /** 先按示例回填（保证自动生成的密钥写进文本里），再按包名存一个新版本到服务器 */
  async function save() {
    if (!input.trim()) {
      setErr('先粘贴配置文本')
      return
    }
    if (!token) {
      setErr('先在下方「服务器存档」里输入口令')
      archiveRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    const text = formatConfig(input, { autoGenerate, aesKeyLength, keys: keysFor(input) })
    const parsed = parseConfig(text)
    if (!parsed.pkg) {
      setErr('配置里没找到包名。存档按包名归档，补上「包名: com.xxx.xxx」再保存')
      return
    }
    if (text !== input) {
      setUndo({ before: canUndo ? undo.before : input, after: text })
      setInput(text)
    }
    setErr('')
    setNotice('')
    setSaving(true)
    try {
      const r = await putConfig(token, parsed.pkg, text, parsed.info.appName)
      setNotice(
        r.unchanged
          ? `${r.id} 和上次保存的内容一样，没有新增版本`
          : `已保存 ${r.id}，共 ${r.versionCount} 个版本`,
      )
      setArchiveTick((t) => t + 1)
    } catch (e) {
      if (e instanceof StoreError && e.status === 401) {
        setToken('')
        setErr('存档口令不对，在下方「服务器存档」里重新输入')
      } else {
        setErr(`保存失败：${e instanceof Error ? e.message : String(e)}`)
      }
    } finally {
      setSaving(false)
    }
  }

  /** 从存档载入：替换配置文本并直接生成 */
  function loadFromArchive(content: string, label: string) {
    setInput(content)
    setUndo(null)
    void run({}, content)
    setNotice(`已载入 ${label}`)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  /** 改了生成选项：已经出过结果就顺手刷新，免得结果和选项对不上 */
  function rerun(over: Partial<GenerateOptions>) {
    if (fields) void run(over)
  }

  const missing = fields?.filter((f) => f.status === 'missing') ?? []
  const generated = fields?.filter((f) => f.status === 'generated') ?? []
  const warned = fields?.filter((f) => f.status === 'warn') ?? []

  return (
    <ToolShell
      title="配置生成器"
      desc="从配置文本里提取打包需要的 key=value，入口域名会解析成 IP。格式不规范、只给一部分也能认，后台 / 中转密钥缺了可以自动生成。"
    >
      <Toolbar className="items-center">
        <Button variant="primary" onClick={() => void run()} disabled={busy} title="⌘ / Ctrl + Enter">
          <Play size={15} />
          {busy ? '生成中…' : '生成'}
        </Button>
        <ClearButton
          onClick={() => {
            setInput('')
            setFields(null)
            setOutput('')
            setErr('')
            setNotice('')
            setUndo(null)
          }}
        />
        <div className="flex-1" />
        <Choice
          label="server"
          title="入口域名要不要联网解析成 IP。联网时只把域名发给公共 DNS"
          value={resolveServer ? 'on' : 'off'}
          onChange={(v) => {
            const on = v === 'on'
            setResolveServer(on)
            rerun({ resolveServer: on })
          }}
          options={[
            { value: 'on', label: '解析 IP' },
            { value: 'off', label: '不联网' },
          ]}
        />
        <Choice
          label="缺的密钥"
          title="后台 / 中转配置没给全时，缺的 key 自动生成还是留空"
          value={autoGenerate ? 'on' : 'off'}
          onChange={(v) => {
            const on = v === 'on'
            setAutoGenerate(on)
            rerun({ autoGenerate: on })
          }}
          options={[
            { value: 'on', label: '自动生成' },
            { value: 'off', label: '留空' },
          ]}
        />
        <Choice
          label="aes_key"
          title="自动生成的 aes_key 长度；package_key、sign_key、aes_iv 固定 16 位"
          disabled={!autoGenerate}
          value={String(aesKeyLength)}
          onChange={(v) => {
            const n = Number(v) as AesKeyLength
            setAesKeyLength(n)
            saveAesLength(n)
            rerun({ aesKeyLength: n })
          }}
          options={AES_KEY_LENGTHS.map((n) => ({ value: String(n), label: `${n} 位` }))}
        />
        <Button
          className="w-9 px-0"
          disabled={!autoGenerate}
          title="换一组密钥（不点的话重复生成都用同一组）"
          aria-label="换一组密钥"
          onClick={() => {
            const k = makeKeys()
            setKeys(k)
            rerun({ keys: k })
          }}
        >
          <RefreshCw size={15} />
        </Button>
      </Toolbar>

      {err && <Alert>{err}</Alert>}
      {notice && <Alert kind="ok">{notice}</Alert>}

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel
          title="配置文本"
          actions={
            <>
              {canUndo && (
                <Button
                  size="sm"
                  variant="ghost"
                  title="恢复成回填前的原文"
                  onClick={() => {
                    setInput(undo.before)
                    setUndo(null)
                  }}
                >
                  <Undo2 size={14} />
                  撤销
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                disabled={!input.trim()}
                title="按示例格式重排，补上和结果里同一组密钥；回填后密钥就写进文本里了"
                onClick={backfill}
              >
                <WandSparkles size={14} />
                按示例回填
              </Button>
              <CopyButton text={input} />
              <Button
                size="sm"
                variant="ghost"
                disabled={!input.trim() || saving}
                title="按示例回填后，按包名存一个新版本到服务器"
                onClick={() => void save()}
              >
                <CloudUpload size={14} />
                {saving ? '保存中…' : '保存'}
              </Button>
            </>
          }
          bodyClassName="p-0"
        >
          <TextArea
            value={input}
            onChange={(e) => {
              setInput(e.target.value)
              setNotice('')
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault()
                void run()
              }
            }}
            placeholder="粘贴配置文本，⌘ / Ctrl + Enter 生成"
            className="min-h-[380px] rounded-none border-0"
          />
        </Panel>

        <Panel
          title="结果 key=value"
          actions={
            <>
              <CopyButton text={output} />
              <DownloadButton filename="app-config.properties" text={output} />
            </>
          }
          bodyClassName={fields ? 'p-0' : 'p-3'}
        >
          {fields ? (
            <TextArea readOnly value={output} className="min-h-[380px] rounded-none border-0" />
          ) : (
            <div className="py-32 text-center text-sm text-muted">粘贴配置文本后点「生成」，或按 ⌘ / Ctrl + Enter</div>
          )}
        </Panel>
      </div>

      {fields && (
        <Panel
          title={
            <span className="flex items-center gap-2">
              解析明细
              {missing.length > 0 && <span className="text-xs font-normal text-warn">{missing.length} 项未取到</span>}
              {warned.length > 0 && <span className="text-xs font-normal text-warn">{warned.length} 项需核对</span>}
              {generated.length > 0 && (
                <span className="text-xs font-normal text-brand">{generated.length} 项含自动生成的密钥</span>
              )}
            </span>
          }
          bodyClassName="p-0"
        >
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-2 text-muted">
              <tr>
                <th className="w-8 px-3 py-2 font-medium"></th>
                <th className="px-3 py-2 font-medium">Key</th>
                <th className="px-3 py-2 font-medium">值</th>
                <th className="px-3 py-2 font-medium">说明</th>
              </tr>
            </thead>
            <tbody>
              {fields.map((f) => (
                <tr key={f.key} className="border-t border-line align-top">
                  <td className="px-3 py-1.5">{STATUS_ICON[f.status]}</td>
                  <td className="px-3 py-1.5 font-mono whitespace-nowrap">{f.key}</td>
                  <td className="px-3 py-1.5 font-mono break-all">
                    {f.value || <span className="text-muted">—</span>}
                  </td>
                  <td className="px-3 py-1.5 text-muted">{f.note ?? f.label}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      <div ref={archiveRef} className="scroll-mt-4">
        <ConfigArchive token={token} onToken={setToken} refreshKey={archiveTick} onLoad={loadFromArchive} />
      </div>

      <DnsPanel />

      <p className="text-xs leading-relaxed text-muted">
        注意：这是站内唯一会联网的工具。生成时<b className="text-fg">只有入口域名</b>会发给公共 DNS
        （阿里 / Cloudflare / Google，按顺序回退）换取 IP。配置正文里的 package_key、sign_key、aes_key
        等内容<b className="text-fg">只在点「保存」时</b>发到本站自己的存档服务（要口令），不会发给第三方。
        不想联网就把 server 选成「不联网」，其余字段照常解析。自动生成的密钥用浏览器本地的安全随机数（Web Crypto）生成，同样不联网；
        <b className="text-fg">记得把生成的密钥同步给后台</b>，否则 App 和服务端对不上。
      </p>
    </ToolShell>
  )
}

function DnsPanel() {
  const [domain, setDomain] = useState('')
  const [ip, setIp] = useState('')
  const [via, setVia] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function go() {
    const host = normalizeHost(domain)
    if (!host) {
      setErr('先输入域名')
      return
    }
    setErr('')
    setBusy(true)
    setIp('')
    try {
      const r = await resolveIp(host)
      if ('ip' in r) {
        setIp(r.ip)
        setVia(r.via)
      } else {
        setErr(r.error)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel title="域名解析">
      <div className="flex flex-col gap-2">
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Globe size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
            <Input
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void go()}
              placeholder="输入域名或完整 URL，回车解析"
              className="pl-8 font-mono"
            />
          </div>
          <Button variant="primary" onClick={go} disabled={busy} className="shrink-0">
            {busy ? '解析中…' : '解析'}
          </Button>
        </div>
        {err && <Alert>{err}</Alert>}
        {ip && (
          <div className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2">
            <code className="flex-1 font-mono text-sm">{ip}</code>
            <span className="text-xs text-muted">{via}</span>
            <CopyButton text={ip} />
          </div>
        )}
      </div>
    </Panel>
  )
}
