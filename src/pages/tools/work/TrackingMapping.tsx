import { useMemo, useRef, useState } from 'react'
import CryptoJS from 'crypto-js'
import { ListPlus, Play, Plus, RotateCcw } from 'lucide-react'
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

/** 默认字段词表，与后端脚本保持一致 */
const DEFAULT_WORDS = [
  'modular', 'page', 'start_time', 'end_time', 'duration', 'package_id',
  'leave_by', 'product_id', 'product_term', 'product_rate', 'product_position',
  'product_num', 'action_cnt', 'package_type', 'extra', 'repaymane_test',
  'amount_selection', 'default_select_num', 'final_select_num', 'product_cnt',
  'cancel_product_cnt', 'permission_types_apply', 'permission_types_fail',
  'repay_type', 'expiry_date', 'apply_amount', 'fee_amount',
  'is_click_repay_detail', 'is_click_loan_info', 'loan_info', 'base_info',
  'emergency_contact', 'biometric', 'idcard', 'first_bankcard', 'add_bankcard',
  'question', 'balance', 'is_click', 'is_confirm', 'apply_amt', 'expiry_amt',
  'ocr_detail', 'result', 'failCount', 'modifyStartTime', 'modifyDuration',
  'isModified', 'modifyEditDistance', 'ocr_reuse',
]

const DEFAULT_TEXT = DEFAULT_WORDS.join('\n')
const WORDS_KEY = 'wm-tracking-words'

function loadWords(): string {
  try {
    return localStorage.getItem(WORDS_KEY) ?? DEFAULT_TEXT
  } catch {
    return DEFAULT_TEXT
  }
}

function saveWords(text: string) {
  try {
    if (text === DEFAULT_TEXT) localStorage.removeItem(WORDS_KEY)
    else localStorage.setItem(WORDS_KEY, text)
  } catch {
    /* 隐私模式下忽略 */
  }
}

/** 一行一个字段，去掉空行与重复项，保留原有顺序 */
function parseWords(text: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of text.split('\n')) {
    const w = raw.trim()
    if (w && !seen.has(w)) {
      seen.add(w)
      out.push(w)
    }
  }
  return out
}

interface Params {
  index: number
  prefix: string
  packageKeys: string
  wordsText: string
}

interface Result {
  mapping: Record<string, string>
  count: number
  collisions: Array<[string, string[]]>
  params: Params
}

function build(p: Params): Result {
  const words = parseWords(p.wordsText)
  const mapping: Record<string, string> = {}
  for (const word of words) {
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
    count: words.length,
    collisions: [...byValue.entries()].filter(([, ws]) => ws.length > 1),
    params: p,
  }
}

export default function TrackingMapping() {
  const [index, setIndex] = useState(6)
  const [prefix, setPrefix] = useState('')
  const [packageKeys, setPackageKeys] = useState('')
  const [wordsText, setWordsText] = useState(loadWords)
  const [shape, setShape] = useState<'mapping' | 'full'>('mapping')
  const [result, setResult] = useState<Result | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)

  const params: Params = { index, prefix, packageKeys, wordsText }
  const wordCount = useMemo(() => parseWords(wordsText).length, [wordsText])
  const customized = wordsText !== DEFAULT_TEXT

  // 结果生成后又改了参数时提醒一下，避免把旧结果当成新的
  const stale =
    result !== null &&
    (result.params.index !== index ||
      result.params.prefix !== prefix ||
      result.params.packageKeys !== packageKeys ||
      result.params.wordsText !== wordsText)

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
          <Field label="index · 取末尾位数" hint={index > 0 ? `md5 后 ${index} 位` : '0 表示取完整 32 位'}>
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
              placeholder="如 wm_"
              className="font-mono"
            />
          </Field>
          <Field label="package_keys · 参与哈希的包标识">
            <Input
              value={packageKeys}
              onChange={(e) => setPackageKeys(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && generate()}
              placeholder="拼在字段名前面一起做 md5"
              className="font-mono"
            />
          </Field>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <Button size="md" onClick={() => setEditorOpen(true)}>
            <ListPlus size={15} />
            字段词表
            <span className="ml-1 rounded bg-brand/15 px-1.5 py-0.5 text-[11px] text-brand">{wordCount}</span>
          </Button>
          {customized && <span className="text-xs text-warn">已自定义</span>}
          <div className="flex-1" />
          <Button variant="primary" size="md" onClick={generate}>
            <Play size={15} />
            生成
          </Button>
        </div>
      </Panel>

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
          <div className="py-20 text-center text-sm text-muted">填好参数后点右上角的「生成」</div>
        )}
      </Panel>

      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={`字段词表 · ${wordCount} 个`}
        footer={
          <>
            <Button
              variant="ghost"
              disabled={!customized}
              onClick={() => {
                setWordsText(DEFAULT_TEXT)
                saveWords(DEFAULT_TEXT)
              }}
            >
              <RotateCcw size={14} />
              恢复默认
            </Button>
            <Button variant="primary" onClick={() => setEditorOpen(false)}>
              完成
            </Button>
          </>
        }
      >
        <WordsEditor
          value={wordsText}
          onChange={(text) => {
            setWordsText(text)
            saveWords(text)
          }}
        />
      </Modal>

      <p className="text-xs text-muted">
        算法：<code className="font-mono">prefix + md5(package_keys + 字段名).hexdigest()[-index:]</code>
        ，与后端 Python 脚本逐字节一致。词表改动记在本地浏览器，换设备不会同步。
      </p>
    </ToolShell>
  )
}

function WordsEditor({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  const [draft, setDraft] = useState('')
  const areaRef = useRef<HTMLTextAreaElement>(null)

  const add = () => {
    const w = draft.trim()
    if (!w) return
    if (!parseWords(value).includes(w)) {
      onChange(value.replace(/\s*$/, '') + '\n' + w)
      // 追加后滚到底，让人看见加进去了
      window.setTimeout(() => {
        const el = areaRef.current
        if (el) el.scrollTop = el.scrollHeight
      }, 0)
    }
    setDraft('')
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
          placeholder="输入字段名后回车，追加到末尾"
          className="font-mono"
        />
        <Button onClick={add} disabled={!draft.trim()} className="shrink-0">
          <Plus size={15} />
          添加
        </Button>
      </div>
      <TextArea
        ref={areaRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="一行一个字段名"
        className="min-h-[46vh]"
      />
      <p className="text-xs text-muted">一行一个字段名，空行和重复项会自动忽略。改动即时保存在本地浏览器。</p>
    </div>
  )
}
