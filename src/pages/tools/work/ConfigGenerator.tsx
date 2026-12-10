import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Check, Globe, Play, RefreshCw, Sparkles, TriangleAlert, X } from 'lucide-react'
import ToolShell from '../../../components/ToolShell'
import {
  Alert,
  Button,
  ClearButton,
  CopyButton,
  DownloadButton,
  Input,
  Panel,
  Segmented,
  TextArea,
  Toolbar,
  cx,
} from '../../../components/ui'
import {
  AES_KEY_LENGTHS,
  SAMPLE_INPUT,
  generateConfig,
  makeKeys,
  normalizeHost,
  resolveIp,
} from '../../../lib/config-generator'
import type { AesKeyLength, Field, FieldStatus, GenerateOptions, ResolveResult } from '../../../lib/config-generator'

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
  // 同一个域名只查一次 DNS：改个选项就重新生成时不必再联网
  const dnsCache = useRef(new Map<string, ResolveResult>())
  // DNS 慢的时候连点几次，只认最后一次的结果
  const runId = useRef(0)

  async function cachedResolve(host: string): Promise<ResolveResult> {
    const hit = dnsCache.current.get(host)
    if (hit) return hit
    const r = await resolveIp(host)
    if ('ip' in r) dnsCache.current.set(host, r)
    return r
  }

  async function run(over: Partial<GenerateOptions> = {}) {
    if (!input.trim()) {
      setErr('先粘贴配置文本')
      return
    }
    const id = ++runId.current
    setErr('')
    setBusy(true)
    try {
      const r = await generateConfig(input, {
        resolveServer,
        autoGenerate,
        aesKeyLength,
        keys,
        resolve: cachedResolve,
        ...over,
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
      <Toolbar>
        <Button variant="primary" onClick={() => void run()} disabled={busy}>
          <Play size={15} />
          {busy ? '生成中…' : '生成'}
        </Button>
        <Button onClick={() => setInput(SAMPLE_INPUT)}>示例</Button>
        <ClearButton
          onClick={() => {
            setInput('')
            setFields(null)
            setOutput('')
            setErr('')
          }}
        />
        <label className="flex h-9 cursor-pointer items-center gap-2 text-xs text-muted select-none">
          <input
            type="checkbox"
            checked={resolveServer}
            onChange={(e) => {
              setResolveServer(e.target.checked)
              rerun({ resolveServer: e.target.checked })
            }}
          />
          联网解析 server 的 IP
        </label>
      </Toolbar>

      <Toolbar className="items-center gap-x-3">
        <label className="flex h-9 cursor-pointer items-center gap-2 text-xs text-muted select-none">
          <input
            type="checkbox"
            checked={autoGenerate}
            onChange={(e) => {
              setAutoGenerate(e.target.checked)
              rerun({ autoGenerate: e.target.checked })
            }}
          />
          后台 / 中转密钥缺失时自动生成
        </label>
        <div className={cx('flex items-center gap-2 text-xs text-muted', !autoGenerate && 'pointer-events-none opacity-45')}>
          <span className="font-mono">aes_key</span>
          <Segmented
            value={String(aesKeyLength)}
            onChange={(v) => {
              const n = Number(v) as AesKeyLength
              setAesKeyLength(n)
              saveAesLength(n)
              rerun({ aesKeyLength: n })
            }}
            options={AES_KEY_LENGTHS.map((n) => ({ value: String(n), label: `${n} 位` }))}
          />
          <span>其余 16 位</span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          disabled={!autoGenerate}
          title="重新抽一组随机密钥"
          onClick={() => {
            const k = makeKeys()
            setKeys(k)
            rerun({ keys: k })
          }}
        >
          <RefreshCw size={14} />
          换一组
        </Button>
      </Toolbar>

      {err && <Alert>{err}</Alert>}

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="配置文本" bodyClassName="p-0">
          <TextArea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={SAMPLE_INPUT}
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
            <div className="py-32 text-center text-sm text-muted">粘贴配置文本后点「生成」</div>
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

      <DnsPanel />

      <p className="text-xs leading-relaxed text-muted">
        注意：这是站内唯一会联网的工具。生成时<b className="text-fg">只有入口域名</b>会发给公共 DNS
        （阿里 / Cloudflare / Google，按顺序回退）换取 IP，配置正文里的 package_key、sign_key、aes_key
        等内容<b className="text-fg">不会离开浏览器</b>。不想联网就取消勾选「联网解析 server 的 IP」，
        其余字段照常解析。自动生成的密钥用浏览器本地的安全随机数（Web Crypto）生成，同样不联网；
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
