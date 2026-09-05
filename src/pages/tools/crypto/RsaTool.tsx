import { useState } from 'react'
import JSEncrypt from 'jsencrypt'
import CryptoJS from 'crypto-js'
import { RefreshCw } from 'lucide-react'
import ToolShell from '../../../components/ToolShell'
import {
  Alert,
  Button,
  ClearButton,
  CopyButton,
  Field,
  Panel,
  Segmented,
  Select,
  TextArea,
  Toolbar,
} from '../../../components/ui'
import { errText } from '../../../lib/codec'

type Op = 'encrypt' | 'decrypt' | 'sign' | 'verify'

const DIGESTS = {
  sha256: (s: string) => CryptoJS.SHA256(s).toString(),
  sha1: (s: string) => CryptoJS.SHA1(s).toString(),
  md5: (s: string) => CryptoJS.MD5(s).toString(),
} satisfies Record<string, (s: string) => string>

type DigestName = keyof typeof DIGESTS

export default function RsaTool() {
  const [op, setOp] = useState<Op>('encrypt')
  const [keySize, setKeySize] = useState('2048')
  const [publicKey, setPublicKey] = useState('')
  const [privateKey, setPrivateKey] = useState('')
  const [generating, setGenerating] = useState(false)
  const [input, setInput] = useState('')
  const [signature, setSignature] = useState('')
  const [digest, setDigest] = useState<DigestName>('sha256')
  const [out, setOut] = useState('')
  const [err, setErr] = useState('')
  const [okMsg, setOkMsg] = useState('')

  function generate() {
    setGenerating(true)
    setErr('')
    // 交给下一帧，先让「生成中」渲染出来
    window.setTimeout(() => {
      try {
        const c = new JSEncrypt({ default_key_size: keySize })
        c.getKey()
        setPublicKey(c.getPublicKey())
        setPrivateKey(c.getPrivateKey())
      } catch (e) {
        setErr(errText(e))
      } finally {
        setGenerating(false)
      }
    }, 30)
  }

  function run() {
    setErr('')
    setOkMsg('')
    setOut('')
    try {
      const c = new JSEncrypt()
      if (op === 'encrypt' || op === 'verify') {
        if (!publicKey.trim()) throw new Error('请先填入公钥')
        c.setPublicKey(publicKey.trim())
      } else {
        if (!privateKey.trim()) throw new Error('请先填入私钥')
        c.setPrivateKey(privateKey.trim())
      }

      if (op === 'encrypt') {
        const r = c.encrypt(input)
        if (r === false) throw new Error('加密失败：检查公钥格式，或明文长度超过密钥允许的上限')
        setOut(r)
      } else if (op === 'decrypt') {
        const r = c.decrypt(input.trim())
        if (r === false) throw new Error('解密失败：检查私钥是否匹配、密文是否为 Base64')
        setOut(r)
      } else if (op === 'sign') {
        const r = c.sign(input, DIGESTS[digest], digest)
        if (r === false) throw new Error('签名失败：检查私钥格式')
        setOut(r)
      } else {
        const ok = c.verify(input, signature.trim(), DIGESTS[digest])
        setOkMsg(ok ? '验签通过：内容与签名匹配' : '验签失败：内容或签名不匹配')
      }
    } catch (e) {
      setErr(errText(e))
    }
  }

  return (
    <ToolShell
      title="RSA 加解密"
      desc="生成密钥对、公钥加密 / 私钥解密，以及私钥签名与公钥验签。密钥只存在于当前页面，刷新即丢。"
    >
      <Panel
        title="密钥对"
        actions={
          <>
            <Select value={keySize} onChange={(e) => setKeySize(e.target.value)} className="h-8 w-28">
              <option value="512">512 bit</option>
              <option value="1024">1024 bit</option>
              <option value="2048">2048 bit</option>
            </Select>
            <Button size="sm" variant="primary" onClick={generate} disabled={generating}>
              <RefreshCw size={14} className={generating ? 'animate-spin' : ''} />
              {generating ? '生成中…' : '生成密钥对'}
            </Button>
            <ClearButton
              onClick={() => {
                setPublicKey('')
                setPrivateKey('')
              }}
            />
          </>
        }
      >
        {generating && <Alert kind="warn">正在生成 {keySize} bit 密钥，2048 位可能要几秒，期间页面会短暂无响应。</Alert>}
        <div className="mt-2 grid gap-3 lg:grid-cols-2">
          <Field label={<span className="flex items-center gap-2">公钥 Public Key <CopyButton text={publicKey} /></span>}>
            <TextArea
              value={publicKey}
              onChange={(e) => setPublicKey(e.target.value)}
              placeholder="-----BEGIN PUBLIC KEY-----"
              className="min-h-[170px] text-[11px]"
            />
          </Field>
          <Field label={<span className="flex items-center gap-2">私钥 Private Key <CopyButton text={privateKey} /></span>}>
            <TextArea
              value={privateKey}
              onChange={(e) => setPrivateKey(e.target.value)}
              placeholder="-----BEGIN RSA PRIVATE KEY-----"
              className="min-h-[170px] text-[11px]"
            />
          </Field>
        </div>
      </Panel>

      <Toolbar>
        <Segmented
          value={op}
          onChange={setOp}
          options={[
            { value: 'encrypt', label: '公钥加密' },
            { value: 'decrypt', label: '私钥解密' },
            { value: 'sign', label: '私钥签名' },
            { value: 'verify', label: '公钥验签' },
          ]}
        />
        {(op === 'sign' || op === 'verify') && (
          <label className="flex h-9 items-center gap-2 text-xs text-muted">
            摘要
            <Select value={digest} onChange={(e) => setDigest(e.target.value as DigestName)} className="h-8 w-28">
              <option value="sha256">SHA-256</option>
              <option value="sha1">SHA-1</option>
              <option value="md5">MD5</option>
            </Select>
          </label>
        )}
        <div className="flex-1" />
        <Button variant="primary" size="sm" onClick={run}>
          执行
        </Button>
      </Toolbar>

      {err && <Alert>{err}</Alert>}
      {okMsg && <Alert kind={okMsg.includes('通过') ? 'ok' : 'err'}>{okMsg}</Alert>}

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel
          title={op === 'decrypt' ? '密文（Base64）' : '内容'}
          actions={<ClearButton onClick={() => setInput('')} />}
          bodyClassName="p-0"
        >
          <TextArea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={op === 'decrypt' ? '粘贴 Base64 密文…' : '输入内容…'}
            className="min-h-[200px] rounded-none border-0"
          />
        </Panel>
        {op === 'verify' ? (
          <Panel title="待校验签名（Base64）" bodyClassName="p-0">
            <TextArea
              value={signature}
              onChange={(e) => setSignature(e.target.value)}
              placeholder="粘贴签名…"
              className="min-h-[200px] rounded-none border-0"
            />
          </Panel>
        ) : (
          <Panel title="结果" actions={<CopyButton text={out} />} bodyClassName="p-0">
            <TextArea readOnly value={out} className="min-h-[200px] rounded-none border-0" />
          </Panel>
        )}
      </div>

      <p className="text-xs text-muted">
        提示：RSA 直接加密的明文长度受密钥长度限制（2048 bit 下约 245 字节），长内容通常先用 AES 加密、再用 RSA 加密 AES 密钥。
      </p>
    </ToolShell>
  )
}
