import { useMemo, useState } from 'react'
import CryptoJS from 'crypto-js'
import ToolShell from '../../../components/ToolShell'
import {
  Alert,
  ClearButton,
  CopyButton,
  Field,
  Input,
  Panel,
  Segmented,
  Select,
  TextArea,
  Toolbar,
} from '../../../components/ui'
import { errText } from '../../../lib/codec'
import { bitLength, parseBy, stringifyBy } from '../../../lib/cryptoutil'
import type { OutEnc, TextEnc, WordArray } from '../../../lib/cryptoutil'

const ALGOS = {
  'HMAC-MD5': CryptoJS.HmacMD5,
  'HMAC-SHA1': CryptoJS.HmacSHA1,
  'HMAC-SHA224': CryptoJS.HmacSHA224,
  'HMAC-SHA256': CryptoJS.HmacSHA256,
  'HMAC-SHA384': CryptoJS.HmacSHA384,
  'HMAC-SHA512': CryptoJS.HmacSHA512,
} satisfies Record<string, (m: WordArray | string, k: WordArray | string) => WordArray>

type AlgoName = keyof typeof ALGOS

export default function HmacTool() {
  const [algo, setAlgo] = useState<AlgoName>('HMAC-SHA256')
  const [message, setMessage] = useState('')
  const [key, setKey] = useState('')
  const [keyEnc, setKeyEnc] = useState<TextEnc>('utf8')
  const [outEnc, setOutEnc] = useState<OutEnc>('hex')
  const [upper, setUpper] = useState(false)

  const { out, err, keyBits } = useMemo(() => {
    if (!message || !key) return { out: '', err: '', keyBits: 0 }
    try {
      const k = parseBy(keyEnc, key)
      const digest = ALGOS[algo](message, k)
      const s = stringifyBy(outEnc, digest)
      return { out: outEnc === 'hex' && upper ? s.toUpperCase() : s, err: '', keyBits: bitLength(k) }
    } catch (e) {
      return { out: '', err: errText(e), keyBits: 0 }
    }
  }, [algo, message, key, keyEnc, outEnc, upper])

  return (
    <ToolShell title="HMAC 签名" desc="用密钥对消息做 HMAC。密钥可以按 UTF-8 / Hex / Base64 三种口径解析，和后端对齐时很有用。">
      <Panel title="参数">
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="算法">
            <Select value={algo} onChange={(e) => setAlgo(e.target.value as AlgoName)}>
              {Object.keys(ALGOS).map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="密钥编码">
            <Select value={keyEnc} onChange={(e) => setKeyEnc(e.target.value as TextEnc)}>
              <option value="utf8">UTF-8 文本</option>
              <option value="hex">Hex</option>
              <option value="base64">Base64</option>
            </Select>
          </Field>
          <Field label="输出编码">
            <div className="flex items-center gap-2">
              <Segmented
                value={outEnc}
                onChange={setOutEnc}
                options={[
                  { value: 'hex', label: 'Hex' },
                  { value: 'base64', label: 'Base64' },
                ]}
              />
              {outEnc === 'hex' && (
                <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted select-none">
                  <input type="checkbox" checked={upper} onChange={(e) => setUpper(e.target.checked)} />
                  大写
                </label>
              )}
            </div>
          </Field>
        </div>
        <div className="mt-3">
          <Field label={`密钥${keyBits ? ` · ${keyBits} bit` : ''}`}>
            <Input value={key} onChange={(e) => setKey(e.target.value)} placeholder="签名密钥" className="font-mono" />
          </Field>
        </div>
      </Panel>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="消息" actions={<ClearButton onClick={() => setMessage('')} />} bodyClassName="p-0">
          <TextArea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="待签名的内容…"
            className="min-h-[220px] rounded-none border-0"
          />
        </Panel>
        <Panel title="签名结果" actions={<CopyButton text={out} />} bodyClassName={err ? 'p-3' : 'p-0'}>
          {err ? <Alert>{err}</Alert> : <TextArea readOnly value={out} className="min-h-[220px] rounded-none border-0" />}
        </Panel>
      </div>

      <Toolbar>
        <p className="text-xs text-muted">
          常见坑：后端若把密钥当 Hex 解析，这里也要选 Hex，否则同一串密钥算出的签名不一致。
        </p>
      </Toolbar>
    </ToolShell>
  )
}
