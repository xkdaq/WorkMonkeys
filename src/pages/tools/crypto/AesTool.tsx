import { useMemo, useState } from 'react'
import CryptoJS from 'crypto-js'
import { ArrowLeftRight, RefreshCw } from 'lucide-react'
import ToolShell from '../../../components/ToolShell'
import {
  Alert,
  Button,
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
import { bitLength, parseBy } from '../../../lib/cryptoutil'
import type { OutEnc, TextEnc, WordArray } from '../../../lib/cryptoutil'

/** crypto-js 的 cfg 参数类型，从 encrypt 的签名里推导，避免依赖内部命名空间 */
type CipherCfg = NonNullable<Parameters<typeof CryptoJS.AES.encrypt>[2]>

type CipherName = 'AES' | 'DES' | 'TripleDES' | 'Rabbit' | 'RC4'
type ModeName = 'CBC' | 'ECB' | 'CTR' | 'CFB' | 'OFB'
type PadName = 'Pkcs7' | 'Iso97971' | 'AnsiX923' | 'Iso10126' | 'ZeroPadding' | 'NoPadding'

const CIPHERS: Record<CipherName, typeof CryptoJS.AES> = {
  AES: CryptoJS.AES,
  DES: CryptoJS.DES,
  TripleDES: CryptoJS.TripleDES,
  Rabbit: CryptoJS.Rabbit,
  RC4: CryptoJS.RC4,
}

const MODES: Record<ModeName, typeof CryptoJS.mode.CBC> = {
  CBC: CryptoJS.mode.CBC,
  ECB: CryptoJS.mode.ECB,
  CTR: CryptoJS.mode.CTR,
  CFB: CryptoJS.mode.CFB,
  OFB: CryptoJS.mode.OFB,
}

const PADS: Record<PadName, typeof CryptoJS.pad.Pkcs7> = {
  Pkcs7: CryptoJS.pad.Pkcs7,
  Iso97971: CryptoJS.pad.Iso97971,
  AnsiX923: CryptoJS.pad.AnsiX923,
  Iso10126: CryptoJS.pad.Iso10126,
  ZeroPadding: CryptoJS.pad.ZeroPadding,
  NoPadding: CryptoJS.pad.NoPadding,
}

/** 各算法期望的密钥字节数，用来给出提示（不强制） */
const EXPECT_KEY_BYTES: Partial<Record<CipherName, number[]>> = {
  AES: [16, 24, 32],
  DES: [8],
  TripleDES: [24],
}

function randomHex(bytes: number) {
  return CryptoJS.lib.WordArray.random(bytes).toString(CryptoJS.enc.Hex)
}

export default function AesTool() {
  const [dir, setDir] = useState<'enc' | 'dec'>('enc')
  const [cipher, setCipher] = useState<CipherName>('AES')
  const [mode, setMode] = useState<ModeName>('CBC')
  const [pad, setPad] = useState<PadName>('Pkcs7')
  const [key, setKey] = useState('')
  const [keyEnc, setKeyEnc] = useState<TextEnc>('utf8')
  const [iv, setIv] = useState('')
  const [ivEnc, setIvEnc] = useState<TextEnc>('utf8')
  const [outEnc, setOutEnc] = useState<OutEnc>('base64')
  const [input, setInput] = useState('')

  const isStream = cipher === 'Rabbit' || cipher === 'RC4'
  const needIv = !isStream && mode !== 'ECB'

  const { out, err, hint } = useMemo(() => {
    if (!input || !key) return { out: '', err: '', hint: '' }
    try {
      const k = parseBy(keyEnc, key)
      const cfg: CipherCfg = {}
      if (!isStream) {
        cfg.mode = MODES[mode]
        cfg.padding = PADS[pad]
        if (needIv) cfg.iv = parseBy(ivEnc, iv)
      }
      const algo = CIPHERS[cipher]

      let result: string
      if (dir === 'enc') {
        const encrypted = algo.encrypt(input, k, cfg)
        result = outEnc === 'base64' ? encrypted.toString() : encrypted.ciphertext.toString(CryptoJS.enc.Hex)
      } else {
        const raw = input.trim()
        const cipherParams =
          outEnc === 'base64'
            ? CryptoJS.lib.CipherParams.create({ ciphertext: CryptoJS.enc.Base64.parse(raw) })
            : CryptoJS.lib.CipherParams.create({ ciphertext: CryptoJS.enc.Hex.parse(raw.replace(/[^0-9a-f]/gi, '')) })
        const decrypted: WordArray = algo.decrypt(cipherParams, k, cfg)
        result = decrypted.toString(CryptoJS.enc.Utf8)
        if (!result) throw new Error('解密结果为空：检查密钥、IV、模式与填充是否和加密方一致')
      }

      const expect = EXPECT_KEY_BYTES[cipher]
      const bits = bitLength(k)
      const warn =
        expect && !expect.includes(bits / 8)
          ? `注意：${cipher} 期望密钥长度为 ${expect.map((b) => `${b * 8}`).join(' / ')} bit，当前是 ${bits} bit`
          : ''
      return { out: result, err: '', hint: warn }
    } catch (e) {
      return { out: '', err: errText(e), hint: '' }
    }
  }, [input, key, keyEnc, iv, ivEnc, cipher, mode, pad, outEnc, dir, isStream, needIv])

  return (
    <ToolShell
      title="AES / DES 加解密"
      desc="对称加解密。模式、填充、密钥与 IV 的编码口径都能单独选，方便和服务端 / 客户端实现对齐。"
    >
      <Panel title="参数">
        <div className="grid gap-3 md:grid-cols-3 lg:grid-cols-4">
          <Field label="算法">
            <Select value={cipher} onChange={(e) => setCipher(e.target.value as CipherName)}>
              {Object.keys(CIPHERS).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="模式">
            <Select value={mode} onChange={(e) => setMode(e.target.value as ModeName)} disabled={isStream}>
              {Object.keys(MODES).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="填充">
            <Select value={pad} onChange={(e) => setPad(e.target.value as PadName)} disabled={isStream}>
              {Object.keys(PADS).map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="密文编码">
            <Segmented
              fill
              value={outEnc}
              onChange={setOutEnc}
              options={[
                { value: 'base64', label: 'Base64' },
                { value: 'hex', label: 'Hex' },
              ]}
            />
          </Field>
        </div>

        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <Field label="密钥 Key">
            <div className="flex gap-2">
              <Input value={key} onChange={(e) => setKey(e.target.value)} placeholder="密钥" className="font-mono" />
              <Select value={keyEnc} onChange={(e) => setKeyEnc(e.target.value as TextEnc)} className="w-28">
                <option value="utf8">UTF-8</option>
                <option value="hex">Hex</option>
                <option value="base64">Base64</option>
              </Select>
              <Button
                size="sm"
                className="h-9 shrink-0"
                title="随机生成 16 字节密钥（Hex）"
                onClick={() => {
                  setKey(randomHex(16))
                  setKeyEnc('hex')
                }}
              >
                <RefreshCw size={14} />
              </Button>
            </div>
          </Field>
          <Field label={needIv ? '初始向量 IV' : 'IV（当前模式不需要）'}>
            <div className="flex gap-2">
              <Input
                value={iv}
                onChange={(e) => setIv(e.target.value)}
                disabled={!needIv}
                placeholder={needIv ? 'IV' : '——'}
                className="font-mono"
              />
              <Select
                value={ivEnc}
                onChange={(e) => setIvEnc(e.target.value as TextEnc)}
                disabled={!needIv}
                className="w-28"
              >
                <option value="utf8">UTF-8</option>
                <option value="hex">Hex</option>
                <option value="base64">Base64</option>
              </Select>
              <Button
                size="sm"
                className="h-9 shrink-0"
                disabled={!needIv}
                title="随机生成 16 字节 IV（Hex）"
                onClick={() => {
                  setIv(randomHex(16))
                  setIvEnc('hex')
                }}
              >
                <RefreshCw size={14} />
              </Button>
            </div>
          </Field>
        </div>
      </Panel>

      <Toolbar>
        <Segmented
          value={dir}
          onChange={setDir}
          options={[
            { value: 'enc', label: '加密' },
            { value: 'dec', label: '解密' },
          ]}
        />
        <Button
          size="sm"
          onClick={() => {
            if (out) setInput(out)
            setDir((d) => (d === 'enc' ? 'dec' : 'enc'))
          }}
          title="把结果放回输入并切换方向，快速验证一轮"
        >
          <ArrowLeftRight size={14} />
          回灌验证
        </Button>
      </Toolbar>

      {hint && <Alert kind="warn">{hint}</Alert>}

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel
          title={dir === 'enc' ? '明文' : '密文'}
          actions={<ClearButton onClick={() => setInput('')} />}
          bodyClassName="p-0"
        >
          <TextArea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={dir === 'enc' ? '输入要加密的内容…' : '粘贴密文…'}
            className="min-h-[220px] rounded-none border-0"
          />
        </Panel>
        <Panel title={dir === 'enc' ? '密文' : '明文'} actions={<CopyButton text={out} />} bodyClassName={err ? 'p-3' : 'p-0'}>
          {err ? <Alert>{err}</Alert> : <TextArea readOnly value={out} className="min-h-[220px] rounded-none border-0" />}
        </Panel>
      </div>
    </ToolShell>
  )
}
