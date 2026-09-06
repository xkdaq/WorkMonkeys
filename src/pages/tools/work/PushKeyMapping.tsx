import { useCallback, useEffect, useMemo, useState } from 'react'
import CryptoJS from 'crypto-js'
import { Check, Copy, List, Play, RefreshCw, Shuffle } from 'lucide-react'
import ToolShell from '../../../components/ToolShell'
import {
  Alert,
  Button,
  CopyButton,
  DownloadButton,
  Field,
  Input,
  Modal,
  Panel,
  TextArea,
  useCopy,
} from '../../../components/ui'
import { PUSH_FIELDS_FILE, loadPushKeyFields } from '../../../lib/push-key-fields'

const LETTERS = 'abcdefghijklmnopqrstuvwxyz'
const RANDOM_LEN = 6

interface Params {
  length: number
  packageKey: string
  fields: string[]
}

interface Entry {
  /** 词表里的原字段名 */
  word: string
  /** 6 位随机小写字母前缀 */
  random: string
  /** 最终 key：random_word */
  key: string
  /** 最终值：packageKey 首字符 + md5 末 length 位 */
  value: string
}

interface Result {
  entries: Entry[]
  collisions: Array<[string, string[]]>
  params: Params
}

/** 一批互不重复的随机前缀，免得两个字段顶着同样的前缀看着像出错了 */
function randomPrefixes(n: number): string[] {
  const used = new Set<string>()
  while (used.size < n) {
    const buf = new Uint32Array(RANDOM_LEN)
    crypto.getRandomValues(buf)
    used.add([...buf].map((b) => LETTERS[b % LETTERS.length]).join(''))
  }
  return [...used]
}

function build(p: Params): Result {
  const prefixes = randomPrefixes(p.fields.length)
  // packageKey 为空时 Groovy 那边会直接抛异常，这里上层已经拦住了
  const head = p.packageKey.slice(0, 1)

  const entries: Entry[] = p.fields.map((word, i) => {
    const md5 = CryptoJS.MD5(p.packageKey + word).toString()
    // 对齐 Groovy 的 substring(Math.max(0, len - length))
    const tail = md5.slice(Math.max(0, md5.length - p.length))
    return { word, random: prefixes[i], key: `${prefixes[i]}_${word}`, value: head + tail }
  })

  // 截得太短时不同字段会算出同一个值，推送参数会直接串掉
  const byValue = new Map<string, string[]>()
  for (const e of entries) {
    const list = byValue.get(e.value)
    if (list) list.push(e.word)
    else byValue.set(e.value, [e.word])
  }

  return { entries, collisions: [...byValue.entries()].filter(([, ws]) => ws.length > 1), params: p }
}

/** 表格里用的小复制按钮：只有图标，复制后短暂变成对勾，不撑变列宽 */
function MiniCopy({ text, title }: { text: string; title: string }) {
  const { copied, copy } = useCopy()
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={() => copy(text)}
      className="shrink-0 cursor-pointer rounded p-1 text-muted transition-colors hover:bg-surface-2 hover:text-fg"
    >
      {copied ? <Check size={13} className="text-ok" /> : <Copy size={13} />}
    </button>
  )
}

export default function PushKeyMapping() {
  const [length, setLength] = useState(10)
  const [packageKey, setPackageKey] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const [listOpen, setListOpen] = useState(false)

  /** 词表来自服务器上的静态文件，页面只读不改 */
  const [fields, setFields] = useState<string[]>([])
  const [updatedAt, setUpdatedAt] = useState<string>()
  const [loading, setLoading] = useState(true)
  const [loadErr, setLoadErr] = useState('')

  const reload = useCallback(async () => {
    setLoading(true)
    setLoadErr('')
    try {
      const src = await loadPushKeyFields()
      setFields(src.fields)
      setUpdatedAt(src.updatedAt)
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : String(e))
      setFields([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const ready = !loading && !loadErr && fields.length > 0 && packageKey !== ''
  const params: Params = { length, packageKey, fields }

  // 结果生成后又改了参数时提醒一下，避免把旧结果当成新的
  const stale =
    result !== null &&
    (result.params.length !== length ||
      result.params.packageKey !== packageKey ||
      result.params.fields !== fields)

  const generate = () => {
    if (ready) setResult(build(params))
  }

  const output = useMemo(() => {
    if (!result) return ''
    return JSON.stringify(Object.fromEntries(result.entries.map((e) => [e.key, e.value])), null, 2)
  }, [result])

  return (
    <ToolShell
      title="PushKey 映射"
      desc="按 md5(packageKey + 字段名) 取末尾 N 位、前面拼上 packageKey 首字符，再给每个字段配一个 6 位随机前缀，生成推送字段映射表。"
    >
      <Panel title="参数">
        <div className="grid gap-3 md:grid-cols-[160px_1fr]">
          <Field label="length · 取末尾位数">
            <Input
              type="number"
              min={1}
              max={32}
              value={length}
              onChange={(e) => setLength(Math.min(32, Math.max(1, Number(e.target.value) || 1)))}
              onKeyDown={(e) => e.key === 'Enter' && generate()}
              className="font-mono"
            />
          </Field>
          <Field label="packageKey · 参与哈希的包标识（首字符也会拼到结果前面）">
            <Input
              value={packageKey}
              onChange={(e) => setPackageKey(e.target.value.trim())}
              onKeyDown={(e) => e.key === 'Enter' && generate()}
              placeholder="必填，留空无法生成"
              className="font-mono"
            />
          </Field>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <Button size="md" onClick={() => setListOpen(true)} disabled={loading || !!loadErr}>
            <List size={15} />
            字段词表
            <span className="ml-1 rounded bg-brand/15 px-1.5 py-0.5 text-[11px] text-brand">
              {loading ? '…' : fields.length}
            </span>
          </Button>
          {updatedAt && <span className="text-xs text-muted">更新于 {updatedAt}</span>}
          <div className="flex-1" />
          <span className="text-xs text-muted">
            映射值 = 首字符 + md5 末 {length} 位，共 {length + 1} 位
          </span>
          <Button variant="primary" size="md" onClick={generate} disabled={!ready}>
            <Play size={15} />
            生成
          </Button>
        </div>
      </Panel>

      {loadErr && (
        <Alert>
          {`${loadErr}\n检查服务器上是否存在 ${PUSH_FIELDS_FILE}。`}
          <button onClick={() => void reload()} className="mt-2 block cursor-pointer underline">
            重试
          </button>
        </Alert>
      )}

      {stale && <Alert kind="warn">参数已改动，下面还是上一次的结果，点「生成」刷新。</Alert>}

      {result && result.collisions.length > 0 && (
        <Alert>
          {`检测到 ${result.collisions.length} 组映射值冲突，不同字段会写到同一个值，请把 length 调大：\n` +
            result.collisions.map(([v, ws]) => `  ${v} ← ${ws.join(', ')}`).join('\n')}
        </Alert>
      )}

      <Panel
        title={result ? `结果 JSON · ${result.entries.length} 个字段` : '结果 JSON'}
        actions={
          <>
            {result && (
              <Button size="sm" variant="ghost" onClick={() => setResult(build(result.params))} title="只换随机前缀，参数不变">
                <Shuffle size={14} />
                换一批随机前缀
              </Button>
            )}
            <CopyButton text={output} />
            <DownloadButton filename="push-key-mapping.json" text={output} />
          </>
        }
        bodyClassName={result ? 'p-0' : 'p-3'}
      >
        {result ? (
          <TextArea readOnly value={output} className="min-h-[320px] rounded-none border-0" />
        ) : (
          <div className="py-20 text-center text-sm text-muted">
            {loading
              ? '正在读取字段词表…'
              : packageKey === ''
                ? '先填 packageKey，再点右上角的「生成」'
                : '填好参数后点右上角的「生成」'}
          </div>
        )}
      </Panel>

      {result && (
        <Panel title="对应表" bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-2 text-muted">
                <tr>
                  <th className="w-8 px-3 py-2 text-right font-medium">#</th>
                  <th className="px-3 py-2 font-medium">原字段</th>
                  <th className="px-3 py-2 font-medium">映射 Key</th>
                  <th className="px-3 py-2 font-medium">映射值</th>
                  <th className="w-16 px-3 py-2 font-medium">整行</th>
                </tr>
              </thead>
              <tbody>
                {result.entries.map((e, i) => (
                  <tr key={e.word} className="border-t border-line align-middle">
                    <td className="px-3 py-1.5 text-right tabular-nums text-muted">{i + 1}</td>
                    <td className="px-3 py-1.5 font-mono whitespace-nowrap">{e.word}</td>
                    <td className="px-3 py-1.5">
                      <div className="flex items-center gap-1">
                        <code className="min-w-0 font-mono break-all">
                          <span className="text-brand">{e.random}</span>_{e.word}
                        </code>
                        <MiniCopy text={e.key} title={`复制 ${e.key}`} />
                      </div>
                    </td>
                    <td className="px-3 py-1.5">
                      <div className="flex items-center gap-1">
                        <code className="min-w-0 font-mono break-all">{e.value}</code>
                        <MiniCopy text={e.value} title={`复制 ${e.value}`} />
                      </div>
                    </td>
                    <td className="px-3 py-1.5">
                      <MiniCopy text={`"${e.key}": "${e.value}"`} title="复制这一行的 JSON 键值对" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <p className="text-xs leading-relaxed text-muted">
        随机前缀每次点「生成」都会重新抽，同一份参数两次生成的 Key 不一样（值不变）。定稿后请以这份结果为准，
        别再重新生成。
      </p>

      <Modal
        open={listOpen}
        onClose={() => setListOpen(false)}
        title={`字段词表 · ${fields.length} 个`}
        footer={
          <>
            <Button variant="ghost" onClick={() => void reload()} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              重新加载
            </Button>
            <CopyButton text={fields.join('\n')} label="复制全部" />
            <Button variant="primary" onClick={() => setListOpen(false)}>
              关闭
            </Button>
          </>
        }
      >
        <p className="mb-3 rounded-lg border border-line bg-surface-2 p-2.5 text-xs leading-relaxed text-muted">
          词表来自服务器上的 <code className="font-mono text-fg">{PUSH_FIELDS_FILE}</code>，页面只读。
          增删字段请直接改那个文件，保存后刷新页面（或点下面的「重新加载」）即生效，不用重新构建。
        </p>
        <ol className="grid grid-cols-1 gap-x-4 gap-y-0.5 sm:grid-cols-2">
          {fields.map((f, i) => (
            <li key={f} className="flex items-baseline gap-2 border-b border-line/60 py-1 text-xs">
              <span className="w-6 shrink-0 text-right tabular-nums text-muted">{i + 1}</span>
              <code className="min-w-0 flex-1 font-mono break-all">{f}</code>
            </li>
          ))}
        </ol>
      </Modal>
    </ToolShell>
  )
}
