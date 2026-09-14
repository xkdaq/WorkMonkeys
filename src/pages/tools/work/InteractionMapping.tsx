import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Copy, List, Play, RefreshCw, Shuffle } from 'lucide-react'
import ToolShell from '../../../components/ToolShell'
import {
  Alert,
  Button,
  CopyButton,
  DownloadButton,
  Input,
  Modal,
  Panel,
  Segmented,
  TextArea,
  useCopy,
} from '../../../components/ui'
import {
  INTERACTION_FIELDS_FILE,
  INTERACTION_WORDS_FILE,
  buildMapping,
  loadInteractionFields,
  loadInteractionWords,
} from '../../../lib/interaction-mapping'
import type { MappingResult } from '../../../lib/interaction-mapping'

type Shape = 'mapping' | 'reverse' | 'full'

/** 词表弹窗一次最多渲染多少条，超出的靠搜索找 */
const LIST_LIMIT = 400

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

export default function InteractionMapping() {
  const [shape, setShape] = useState<Shape>('mapping')
  const [result, setResult] = useState<MappingResult | null>(null)
  const [listOpen, setListOpen] = useState(false)
  const [listTab, setListTab] = useState<'fields' | 'words'>('fields')
  const [listQuery, setListQuery] = useState('')

  /** 字段集合与单词池都来自服务器上的静态文件，页面只读不改 */
  const [fields, setFields] = useState<string[]>([])
  const [words, setWords] = useState<string[]>([])
  const [fieldsAt, setFieldsAt] = useState<string>()
  const [wordsAt, setWordsAt] = useState<string>()
  const [loading, setLoading] = useState(true)
  const [loadErr, setLoadErr] = useState('')
  const [genErr, setGenErr] = useState('')

  const reload = useCallback(async () => {
    setLoading(true)
    setLoadErr('')
    try {
      const [f, w] = await Promise.all([loadInteractionFields(), loadInteractionWords()])
      setFields(f.fields)
      setWords(w.fields)
      setFieldsAt(f.updatedAt)
      setWordsAt(w.updatedAt)
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : String(e))
      setFields([])
      setWords([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const ready = !loading && !loadErr && fields.length > 0 && words.length > 0

  // 词表在结果生成后被重新加载过时提醒一下，避免把旧结果当成新的
  const stale = result !== null && (result.fields !== fields || result.words !== words)

  const generate = () => {
    if (!ready) return
    try {
      setResult(buildMapping(fields, words))
      setGenErr('')
    } catch (e) {
      setResult(null)
      setGenErr(e instanceof Error ? e.message : String(e))
    }
  }

  const output = useMemo(() => {
    if (!result) return ''
    const payload =
      shape === 'reverse'
        ? result.reverse
        : shape === 'full'
          ? { count: result.entries.length, generatedAt: result.generatedAt, mapping: result.mapping }
          : result.mapping
    return JSON.stringify(payload, null, 2)
  }, [result, shape])

  /** 对应表导出：制表符分隔，直接粘进表格或 IM 里都不会散 */
  const table = useMemo(
    () =>
      result
        ? ['原字段\t映射单词', ...result.entries.map((e) => `${e.field}\t${e.word}`)].join('\n')
        : '',
    [result],
  )

  const listItems = listTab === 'fields' ? fields : words
  // 单词池有五千多条，全渲染会卡；这里带搜索并限制一次渲染的条数
  const filtered = useMemo(() => {
    const q = listQuery.trim().toLowerCase()
    return q ? listItems.filter((w) => w.includes(q)) : listItems
  }, [listItems, listQuery])
  const shown = filtered.slice(0, LIST_LIMIT)

  return (
    <ToolShell
      title="前端交互映射"
      desc="把固定的前端交互字段集合随机映射成一组互不重复的中性英文单词，输出 JSON 与对应表。"
    >
      <Panel title="参数">
        <p className="text-xs leading-relaxed text-muted">
          字段集合与单词池都放在服务器上，页面只读。点「生成」按 CSPRNG 从单词池里抽词，
          单次生成的映射值互不重复，也不会抽到与原字段同名的单词。
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <Button
            size="md"
            onClick={() => {
              setListTab('fields')
              setListOpen(true)
            }}
            disabled={loading || !!loadErr}
          >
            <List size={15} />
            固定字段
            <span className="ml-1 rounded bg-brand/15 px-1.5 py-0.5 text-[11px] text-brand">
              {loading ? '…' : fields.length}
            </span>
          </Button>
          <Button
            size="md"
            onClick={() => {
              setListTab('words')
              setListOpen(true)
            }}
            disabled={loading || !!loadErr}
          >
            <List size={15} />
            单词池
            <span className="ml-1 rounded bg-brand/15 px-1.5 py-0.5 text-[11px] text-brand">
              {loading ? '…' : words.length}
            </span>
          </Button>
          <div className="flex-1" />
          <Button variant="primary" size="md" onClick={generate} disabled={!ready}>
            <Play size={15} />
            生成
          </Button>
        </div>
      </Panel>

      {loadErr && (
        <Alert>
          {`${loadErr}\n检查服务器上是否存在 ${INTERACTION_FIELDS_FILE} 与 ${INTERACTION_WORDS_FILE}。`}
          <button onClick={() => void reload()} className="mt-2 block cursor-pointer underline">
            重试
          </button>
        </Alert>
      )}

      {genErr && <Alert>{`${genErr}\n请往 ${INTERACTION_WORDS_FILE} 里补充单词。`}</Alert>}

      {stale && <Alert kind="warn">词表已重新加载，下面还是上一次的结果，点「生成」刷新。</Alert>}

      <Panel
        title={result ? `结果 JSON · ${result.entries.length} 个字段` : '结果 JSON'}
        actions={
          <>
            <Segmented
              value={shape}
              onChange={setShape}
              options={[
                { value: 'mapping', label: '原 → 词' },
                { value: 'reverse', label: '词 → 原' },
                { value: 'full', label: '带 count' },
              ]}
            />
            {result && (
              <Button size="sm" variant="ghost" onClick={generate} title="重新抽一组单词">
                <Shuffle size={14} />
                换一批
              </Button>
            )}
            <CopyButton text={output} />
            <DownloadButton filename="interaction-mapping.json" text={output} />
          </>
        }
        bodyClassName={result ? 'p-0' : 'p-3'}
      >
        {result ? (
          <TextArea readOnly value={output} className="min-h-[440px] rounded-none border-0" />
        ) : (
          <div className="py-20 text-center text-sm text-muted">
            {loading ? '正在读取字段集合与单词池…' : '点右上角的「生成」'}
          </div>
        )}
      </Panel>

      {result && (
        <Panel
          title="对应表"
          actions={
            <>
              <CopyButton text={table} label="复制对应表" />
              <DownloadButton filename="interaction-mapping.tsv" text={table} />
            </>
          }
          bodyClassName="p-0"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-2 text-muted">
                <tr>
                  <th className="w-8 px-3 py-2 text-right font-medium">#</th>
                  <th className="px-3 py-2 font-medium">原字段</th>
                  <th className="px-3 py-2 font-medium">映射单词</th>
                  <th className="w-16 px-3 py-2 font-medium">整行</th>
                </tr>
              </thead>
              <tbody>
                {result.entries.map((e, i) => (
                  <tr key={e.field} className="border-t border-line align-middle">
                    <td className="px-3 py-1.5 text-right tabular-nums text-muted">{i + 1}</td>
                    <td className="px-3 py-1.5 font-mono whitespace-nowrap">{e.field}</td>
                    <td className="px-3 py-1.5">
                      <div className="flex items-center gap-1">
                        <code className="min-w-0 font-mono break-all text-brand">{e.word}</code>
                        <MiniCopy text={e.word} title={`复制 ${e.word}`} />
                      </div>
                    </td>
                    <td className="px-3 py-1.5">
                      <MiniCopy text={`"${e.field}": "${e.word}"`} title="复制这一行的 JSON 键值对" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <p className="text-xs leading-relaxed text-muted">
        每点一次「生成」都会重抽，同一份字段集合两次生成的单词不一样。定稿后请以这份结果为准，别再重新生成。
      </p>

      <Modal
        open={listOpen}
        onClose={() => setListOpen(false)}
        title={listTab === 'fields' ? `固定字段 · ${fields.length} 个` : `单词池 · ${words.length} 个`}
        footer={
          <>
            <Button variant="ghost" onClick={() => void reload()} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              重新加载
            </Button>
            <CopyButton text={filtered.join('\n')} label="复制全部" />
            <Button variant="primary" onClick={() => setListOpen(false)}>
              关闭
            </Button>
          </>
        }
      >
        <div className="mb-3">
          <Segmented
            value={listTab}
            onChange={(v) => {
              setListTab(v)
              setListQuery('')
            }}
            options={[
              { value: 'fields', label: `固定字段 ${fields.length}` },
              { value: 'words', label: `单词池 ${words.length}` },
            ]}
          />
        </div>
        <p className="mb-3 rounded-lg border border-line bg-surface-2 p-2.5 text-xs leading-relaxed text-muted">
          {listTab === 'fields' ? (
            <>
              字段集合来自服务器上的{' '}
              <code className="font-mono text-fg">{INTERACTION_FIELDS_FILE}</code>
              {fieldsAt && <>（更新于 {fieldsAt}）</>}，页面只读。
            </>
          ) : (
            <>
              单词池来自服务器上的{' '}
              <code className="font-mono text-fg">{INTERACTION_WORDS_FILE}</code>
              {wordsAt && <>（更新于 {wordsAt}）</>}，页面只读。单词需为纯小写字母。
            </>
          )}{' '}
          增删请直接改那个文件，保存后刷新页面（或点下面的「重新加载」）即生效，不用重新构建。
        </p>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Input
            value={listQuery}
            onChange={(e) => setListQuery(e.target.value)}
            placeholder="搜索…"
            className="max-w-[220px] font-mono"
          />
          <span className="text-xs text-muted">
            {listQuery.trim() ? `匹配 ${filtered.length} / ${listItems.length}` : `共 ${listItems.length} 条`}
            {filtered.length > shown.length && `，仅显示前 ${shown.length} 条`}
          </span>
        </div>
        <ol className="grid grid-cols-1 gap-x-4 gap-y-0.5 sm:grid-cols-2">
          {shown.map((f, i) => (
            <li key={f} className="flex items-baseline gap-2 border-b border-line/60 py-1 text-xs">
              <span className="w-10 shrink-0 text-right tabular-nums text-muted">{i + 1}</span>
              <code className="min-w-0 flex-1 font-mono break-all">{f}</code>
            </li>
          ))}
        </ol>
        {filtered.length === 0 && (
          <p className="py-6 text-center text-xs text-muted">没有匹配的条目</p>
        )}
      </Modal>
    </ToolShell>
  )
}
