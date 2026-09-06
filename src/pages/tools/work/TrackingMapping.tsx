import { useCallback, useEffect, useMemo, useState } from 'react'
import CryptoJS from 'crypto-js'
import { List, Play, RefreshCw } from 'lucide-react'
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
  Segmented,
  TextArea,
} from '../../../components/ui'
import { FIELDS_FILE, loadFields } from '../../../lib/tracking-fields'

interface Params {
  index: number
  prefix: string
  packageKeys: string
  fields: string[]
}

interface Result {
  mapping: Record<string, string>
  count: number
  collisions: Array<[string, string[]]>
  params: Params
}

function build(p: Params): Result {
  const mapping: Record<string, string> = {}
  for (const word of p.fields) {
    const md5 = CryptoJS.MD5(p.packageKeys + word).toString()
    // 对齐 Python 的 md5[-index:]：index 为 0 时取完整 32 位
    mapping[word] = p.prefix + (p.index > 0 ? md5.slice(-p.index) : md5)
  }

  // 截得太短时不同字段会撞到同一个 key，打点数据会直接串掉
  const byValue = new Map<string, string[]>()
  for (const [w, v] of Object.entries(mapping)) {
    const list = byValue.get(v)
    if (list) list.push(w)
    else byValue.set(v, [w])
  }

  return {
    mapping,
    count: p.fields.length,
    collisions: [...byValue.entries()].filter(([, ws]) => ws.length > 1),
    params: p,
  }
}

export default function TrackingMapping() {
  const [index, setIndex] = useState(6)
  const [prefix, setPrefix] = useState('')
  const [packageKeys, setPackageKeys] = useState('')
  const [shape, setShape] = useState<'mapping' | 'full'>('mapping')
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
      const src = await loadFields()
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

  const ready = !loading && !loadErr && fields.length > 0
  const params: Params = { index, prefix, packageKeys, fields }

  // 结果生成后又改了参数时提醒一下，避免把旧结果当成新的
  const stale =
    result !== null &&
    (result.params.index !== index ||
      result.params.prefix !== prefix ||
      result.params.packageKeys !== packageKeys ||
      result.params.fields !== fields)

  const generate = () => setResult(build(params))

  const output = useMemo(() => {
    if (!result) return ''
    const payload = shape === 'full' ? { mapping: result.mapping, count: result.count } : result.mapping
    return JSON.stringify(payload, null, 2)
  }, [result, shape])

  return (
    <ToolShell
      title="行为打点映射"
      desc="按 md5(package_keys + 字段名) 取末尾 N 位、拼上前缀，批量生成打点字段的混淆映射表。"
    >
      <Panel title="参数">
        <div className="grid gap-3 md:grid-cols-[120px_200px_1fr]">
          <Field label="index · 取末尾位数">
            <Input
              type="number"
              min={0}
              max={32}
              value={index}
              onChange={(e) => setIndex(Math.min(32, Math.max(0, Number(e.target.value) || 0)))}
              onKeyDown={(e) => e.key === 'Enter' && generate()}
              className="font-mono"
            />
          </Field>
          <Field label="prefix · 前缀">
            <Input
              value={prefix}
              onChange={(e) => setPrefix(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && generate()}
              className="font-mono"
            />
          </Field>
          <Field label="package_keys · 参与哈希的包标识">
            <Input
              value={packageKeys}
              onChange={(e) => setPackageKeys(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && generate()}
              className="font-mono"
            />
          </Field>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <Button size="md" onClick={() => setListOpen(true)} disabled={!ready}>
            <List size={15} />
            字段词表
            <span className="ml-1 rounded bg-brand/15 px-1.5 py-0.5 text-[11px] text-brand">
              {loading ? '…' : fields.length}
            </span>
          </Button>
          {updatedAt && <span className="text-xs text-muted">更新于 {updatedAt}</span>}
          <div className="flex-1" />
          <Button variant="primary" size="md" onClick={generate} disabled={!ready}>
            <Play size={15} />
            生成
          </Button>
        </div>
      </Panel>

      {loadErr && (
        <Alert>
          {`${loadErr}\n检查服务器上是否存在 ${FIELDS_FILE}。`}
          <button onClick={() => void reload()} className="mt-2 block cursor-pointer underline">
            重试
          </button>
        </Alert>
      )}

      {stale && <Alert kind="warn">参数已改动，下面还是上一次的结果，点「生成」刷新。</Alert>}

      {result && result.collisions.length > 0 && (
        <Alert>
          {`检测到 ${result.collisions.length} 组映射值冲突，不同字段会写到同一个 key，请把 index 调大：\n` +
            result.collisions.map(([v, ws]) => `  ${v} ← ${ws.join(', ')}`).join('\n')}
        </Alert>
      )}

      <Panel
        title={result ? `结果 JSON · ${result.count} 个字段` : '结果 JSON'}
        actions={
          <>
            <Segmented
              value={shape}
              onChange={setShape}
              options={[
                { value: 'mapping', label: '仅 mapping' },
                { value: 'full', label: 'mapping + count' },
              ]}
            />
            <CopyButton text={output} />
            <DownloadButton filename="tracking-mapping.json" text={output} />
          </>
        }
        bodyClassName={result ? 'p-0' : 'p-3'}
      >
        {result ? (
          <TextArea readOnly value={output} className="min-h-[440px] rounded-none border-0" />
        ) : (
          <div className="py-20 text-center text-sm text-muted">
            {loading ? '正在读取字段词表…' : '填好参数后点右上角的「生成」'}
          </div>
        )}
      </Panel>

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
          词表来自服务器上的 <code className="font-mono text-fg">{FIELDS_FILE}</code>，页面只读。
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
