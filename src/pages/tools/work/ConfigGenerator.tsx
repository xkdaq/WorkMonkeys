import { useState } from 'react'
import { Check, Globe, Play, X } from 'lucide-react'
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
} from '../../../components/ui'
import { SAMPLE_INPUT, generateConfig, normalizeHost, resolveIp } from '../../../lib/config-generator'
import type { Field } from '../../../lib/config-generator'

export default function ConfigGenerator() {
  const [input, setInput] = useState('')
  const [fields, setFields] = useState<Field[] | null>(null)
  const [output, setOutput] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [resolveServer, setResolveServer] = useState(true)

  async function run() {
    if (!input.trim()) {
      setErr('先粘贴配置文本')
      return
    }
    setErr('')
    setBusy(true)
    try {
      const r = await generateConfig(input, resolveServer)
      setFields(r.fields)
      setOutput(r.output)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const failed = fields?.filter((f) => !f.ok) ?? []

  return (
    <ToolShell title="配置生成器" desc="从结构化配置文本里提取打包需要的 key=value，入口域名会解析成 IP。">
      <Toolbar>
        <Button variant="primary" onClick={run} disabled={busy}>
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
          <input type="checkbox" checked={resolveServer} onChange={(e) => setResolveServer(e.target.checked)} />
          联网解析 server 的 IP
        </label>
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
              {failed.length > 0 && <span className="text-xs font-normal text-warn">{failed.length} 项未取到</span>}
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
                  <td className="px-3 py-1.5">
                    {f.ok ? <Check size={14} className="text-ok" /> : <X size={14} className="text-warn" />}
                  </td>
                  <td className="px-3 py-1.5 font-mono whitespace-nowrap">{f.key}</td>
                  <td className="px-3 py-1.5 font-mono break-all">
                    {f.value || <span className="text-muted">—</span>}
                  </td>
                  <td className="px-3 py-1.5 text-muted">
                    {f.note ?? f.label}
                  </td>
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
        其余字段照常解析。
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
