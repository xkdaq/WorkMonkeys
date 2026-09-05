import { useEffect, useMemo, useState } from 'react'
import CryptoJS from 'crypto-js'
import ToolShell from '../../../components/ToolShell'
import { Alert, Button, ClearButton, CopyButton, Input, KV, Panel, TextArea, Toolbar } from '../../../components/ui'
import { base64Decode, errText } from '../../../lib/codec'

const TIME_CLAIMS = new Set(['exp', 'iat', 'nbf', 'auth_time', 'updated_at'])

const CLAIM_DESC: Record<string, string> = {
  iss: '签发方',
  sub: '主体（一般是用户 ID）',
  aud: '接收方',
  exp: '过期时间',
  nbf: '生效时间',
  iat: '签发时间',
  jti: '令牌唯一 ID',
}

function fmtTime(sec: number, now: number) {
  const d = new Date(sec * 1000)
  if (Number.isNaN(d.getTime())) return '无效时间'
  const diff = d.getTime() - now
  const abs = Math.abs(diff)
  const unit =
    abs < 60_000
      ? `${Math.round(abs / 1000)} 秒`
      : abs < 3_600_000
        ? `${Math.round(abs / 60_000)} 分钟`
        : abs < 86_400_000
          ? `${Math.round(abs / 3_600_000)} 小时`
          : `${Math.round(abs / 86_400_000)} 天`
  return `${d.toLocaleString('zh-CN')} （${diff >= 0 ? `还有 ${unit}` : `${unit}前`}）`
}

export default function JwtDecoder() {
  const [token, setToken] = useState('')
  const [secret, setSecret] = useState('')
  // 用状态里的「现在」而不是渲染期直接取时间，过期状态才会随时间自动翻转
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15_000)
    return () => window.clearInterval(id)
  }, [])

  const parsed = useMemo(() => {
    const t = token.trim()
    if (!t) return null
    const parts = t.split('.')
    if (parts.length < 2) return { err: '不是合法的 JWT：至少要有 header.payload 两段' }
    try {
      const header: unknown = JSON.parse(base64Decode(parts[0]))
      const payload: unknown = JSON.parse(base64Decode(parts[1]))
      return { header, payload, signature: parts[2] ?? '', signingInput: `${parts[0]}.${parts[1]}` }
    } catch (e) {
      return { err: `解析失败：${errText(e)}` }
    }
  }, [token])

  const claims = useMemo(() => {
    if (!parsed || 'err' in parsed) return []
    const p = parsed.payload
    if (!p || typeof p !== 'object') return []
    return Object.entries(p as Record<string, unknown>)
  }, [parsed])

  const expired = useMemo(() => {
    const exp = claims.find(([k]) => k === 'exp')?.[1]
    return typeof exp === 'number' ? exp * 1000 < now : null
  }, [claims, now])

  const verify = useMemo(() => {
    if (!parsed || 'err' in parsed || !secret || !parsed.signature) return null
    const alg = (parsed.header as { alg?: string } | null)?.alg ?? ''
    const fn =
      alg === 'HS256' ? CryptoJS.HmacSHA256 : alg === 'HS384' ? CryptoJS.HmacSHA384 : alg === 'HS512' ? CryptoJS.HmacSHA512 : null
    if (!fn) return { ok: false, note: `只支持 HS256/384/512 本地验签，当前 alg=${alg || '未知'}` }
    const sig = CryptoJS.enc.Base64.stringify(fn(parsed.signingInput, secret))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')
    return { ok: sig === parsed.signature, note: sig === parsed.signature ? '签名校验通过' : '签名不匹配' }
  }, [parsed, secret])

  return (
    <ToolShell title="JWT 解析" desc="拆开 Header / Payload / Signature，标准时间字段会换算成可读时间。HS 系列可以填密钥本地验签。">
      <Toolbar>
        <div className="flex-1" />
        <Button
          size="sm"
          onClick={() =>
            setToken(
              'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMDA4NiIsIm5hbWUiOiJXb3JrTW9ua2V5cyIsImlhdCI6MTcxNzIzODQwMCwiZXhwIjoyMDMyODU4NDAwfQ.6TnFHF9zVYFyeQGmBcqjIvBRZ3OZ1oTZ0mCoNfEMdE0',
            )
          }
        >
          示例
        </Button>
        <ClearButton onClick={() => setToken('')} />
      </Toolbar>

      <Panel title="Token" bodyClassName="p-0">
        <TextArea
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="粘贴 JWT，形如 xxxxx.yyyyy.zzzzz"
          className="min-h-[110px] rounded-none border-0"
        />
      </Panel>

      {parsed && 'err' in parsed && <Alert>{parsed.err}</Alert>}

      {parsed && !('err' in parsed) && (
        <>
          {expired !== null && (
            <Alert kind={expired ? 'err' : 'ok'}>{expired ? '该 Token 已过期' : '该 Token 在有效期内'}</Alert>
          )}

          <div className="grid gap-3 lg:grid-cols-2">
            <Panel title="Header" actions={<CopyButton text={JSON.stringify(parsed.header, null, 2)} />} bodyClassName="p-0">
              <TextArea readOnly value={JSON.stringify(parsed.header, null, 2)} className="min-h-[160px] rounded-none border-0" />
            </Panel>
            <Panel title="Payload" actions={<CopyButton text={JSON.stringify(parsed.payload, null, 2)} />} bodyClassName="p-0">
              <TextArea readOnly value={JSON.stringify(parsed.payload, null, 2)} className="min-h-[160px] rounded-none border-0" />
            </Panel>
          </div>

          {claims.length > 0 && (
            <Panel title="Claims 明细">
              {claims.map(([k, v]) => (
                <KV
                  key={k}
                  k={
                    <span>
                      {k}
                      {CLAIM_DESC[k] ? <span className="ml-1 opacity-70">· {CLAIM_DESC[k]}</span> : null}
                    </span>
                  }
                  v={TIME_CLAIMS.has(k) && typeof v === 'number' ? `${v} → ${fmtTime(v, now)}` : JSON.stringify(v)}
                />
              ))}
            </Panel>
          )}

          <Panel title="签名校验（HS256/384/512）">
            <div className="flex flex-col gap-2">
              <Input
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder="填入签名密钥后在本地校验，不会发送到任何服务器"
              />
              {verify && <Alert kind={verify.ok ? 'ok' : 'warn'}>{verify.note}</Alert>}
              <div className="font-mono text-xs break-all text-muted">signature: {parsed.signature || '（无）'}</div>
            </div>
          </Panel>
        </>
      )}
    </ToolShell>
  )
}
