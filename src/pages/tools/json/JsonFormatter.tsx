import { useMemo, useState } from 'react'
import ToolShell from '../../../components/ToolShell'
import {
  Alert,
  Button,
  ClearButton,
  CopyButton,
  DownloadButton,
  Panel,
  Segmented,
  TextArea,
  Toolbar,
} from '../../../components/ui'
import { SAMPLE_JSON, describeJsonError, sortDeep } from '../../../lib/json'

type Indent = '2' | '4' | 'tab' | 'min'

export default function JsonFormatter() {
  const [input, setInput] = useState('')
  const [indent, setIndent] = useState<Indent>('2')
  const [sortKeys, setSortKeys] = useState(false)

  const result = useMemo(() => {
    const text = input.trim()
    if (!text) return { out: '', err: '', stats: null as null | { keys: number; depth: number; bytes: number } }
    try {
      const parsed: unknown = JSON.parse(text)
      const value = sortKeys ? sortDeep(parsed) : parsed
      const space = indent === 'min' ? undefined : indent === 'tab' ? '\t' : Number(indent)
      const out = JSON.stringify(value, null, space)
      return { out, err: '', stats: { keys: countKeys(parsed), depth: depthOf(parsed), bytes: new Blob([text]).size } }
    } catch (e) {
      return { out: '', err: describeJsonError(text, e), stats: null }
    }
  }, [input, indent, sortKeys])

  return (
    <ToolShell title="JSON 格式化 / 校验" desc="美化、压缩、排序键名、转义与反转义；解析失败时会指出出错的行列。">
      <Toolbar>
        <Segmented
          value={indent}
          onChange={setIndent}
          options={[
            { value: '2', label: '2 空格' },
            { value: '4', label: '4 空格' },
            { value: 'tab', label: 'Tab' },
            { value: 'min', label: '压缩' },
          ]}
        />
        <label className="flex h-9 cursor-pointer items-center gap-2 text-xs text-muted select-none">
          <input type="checkbox" checked={sortKeys} onChange={(e) => setSortKeys(e.target.checked)} />
          键名排序
        </label>
        <div className="flex-1" />
        <Button size="sm" onClick={() => setInput(SAMPLE_JSON)}>
          示例
        </Button>
        <Button
          size="sm"
          disabled={!input.trim()}
          onClick={() => setInput(JSON.stringify(input))}
          title="把当前内容整体转成一个 JSON 字符串字面量"
        >
          转义为字符串
        </Button>
        <Button
          size="sm"
          disabled={!input.trim()}
          onClick={() => {
            try {
              const v: unknown = JSON.parse(input)
              setInput(typeof v === 'string' ? v : input)
            } catch {
              /* 保持原样 */
            }
          }}
          title="把 JSON 字符串字面量还原成原始文本"
        >
          反转义
        </Button>
      </Toolbar>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel
          title="输入"
          actions={<ClearButton onClick={() => setInput('')} />}
          bodyClassName="p-0"
        >
          <TextArea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="在这里粘贴 JSON…"
            className="min-h-[420px] rounded-none border-0 focus:border-0"
          />
        </Panel>

        <Panel
          title="结果"
          actions={
            <>
              <CopyButton text={result.out} />
              <DownloadButton filename="formatted.json" text={result.out} />
            </>
          }
          bodyClassName={result.err ? 'p-3' : 'p-0'}
        >
          {result.err ? (
            <Alert>{result.err}</Alert>
          ) : (
            <TextArea
              readOnly
              value={result.out}
              placeholder="格式化结果会显示在这里"
              className="min-h-[420px] rounded-none border-0 focus:border-0"
            />
          )}
        </Panel>
      </div>

      {result.stats && (
        <div className="flex flex-wrap gap-4 rounded-xl border border-line bg-surface px-4 py-2.5 text-xs text-muted">
          <span>
            原始体积 <b className="text-fg">{result.stats.bytes}</b> B
          </span>
          <span>
            输出体积 <b className="text-fg">{new Blob([result.out]).size}</b> B
          </span>
          <span>
            键总数 <b className="text-fg">{result.stats.keys}</b>
          </span>
          <span>
            最大层级 <b className="text-fg">{result.stats.depth}</b>
          </span>
        </div>
      )}
    </ToolShell>
  )
}

function countKeys(v: unknown): number {
  if (Array.isArray(v)) return v.reduce<number>((n, x) => n + countKeys(x), 0)
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return Object.keys(o).length + Object.values(o).reduce<number>((n, x) => n + countKeys(x), 0)
  }
  return 0
}

function depthOf(v: unknown): number {
  if (Array.isArray(v)) return 1 + v.reduce<number>((m, x) => Math.max(m, depthOf(x)), 0)
  if (v && typeof v === 'object') {
    return (
      1 +
      Object.values(v as Record<string, unknown>).reduce<number>((m, x) => Math.max(m, depthOf(x)), 0)
    )
  }
  return 0
}
