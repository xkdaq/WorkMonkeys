import { useMemo, useState } from 'react'
import { JSONPath } from 'jsonpath-plus'
import ToolShell from '../../../components/ToolShell'
import {
  Alert,
  Button,
  ClearButton,
  CopyButton,
  Input,
  Panel,
  Segmented,
  TextArea,
  Toolbar,
} from '../../../components/ui'
import { SAMPLE_JSON, describeJsonError } from '../../../lib/json'

const CHEATSHEET: Array<[string, string]> = [
  ['$.data.userId', '取指定字段'],
  ['$..tags', '递归查找任意层级的 tags'],
  ['$.list[0]', '数组第一项'],
  ['$.list[-1:]', '数组最后一项'],
  ['$.list[?(@.age>18)]', '条件过滤'],
  ['$.list[*].name', '取每一项的 name'],
  ['$..[?(@.vip==true)]', '递归条件过滤'],
]

type Mode = 'value' | 'path'

export default function JsonPathTool() {
  const [input, setInput] = useState(SAMPLE_JSON)
  const [path, setPath] = useState('$..*')
  const [mode, setMode] = useState<Mode>('value')

  const { out, err, count } = useMemo(() => {
    const text = input.trim()
    if (!text) return { out: '', err: '', count: 0 }
    let json: unknown
    try {
      json = JSON.parse(text)
    } catch (e) {
      return { out: '', err: describeJsonError(text, e), count: 0 }
    }
    if (!path.trim()) return { out: '', err: '', count: 0 }
    try {
      const res: unknown = JSONPath({ path, json: json as object, resultType: mode === 'value' ? 'value' : 'path' })
      const arr = Array.isArray(res) ? res : [res]
      return { out: JSON.stringify(arr, null, 2), err: '', count: arr.length }
    } catch (e) {
      return { out: '', err: e instanceof Error ? e.message : String(e), count: 0 }
    }
  }, [input, path, mode])

  return (
    <ToolShell title="JSONPath 查询" desc="用 JSONPath 表达式从大块 JSON 里捞数据，边写边看命中结果。">
      <Toolbar>
        <label className="flex flex-1 items-center gap-2 text-xs text-muted">
          <span className="shrink-0">表达式</span>
          <Input
            value={path}
            onChange={(e) => setPath(e.target.value)}
            placeholder="$.data.list[?(@.vip==true)].name"
            className="font-mono"
          />
        </label>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'value', label: '取值' },
            { value: 'path', label: '取路径' },
          ]}
        />
      </Toolbar>

      <div className="flex flex-wrap gap-1.5">
        {CHEATSHEET.map(([expr, tip]) => (
          <Button key={expr} size="sm" variant="ghost" title={tip} onClick={() => setPath(expr)}>
            <code className="font-mono text-[11px]">{expr}</code>
          </Button>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="JSON 数据" actions={<ClearButton onClick={() => setInput('')} />} bodyClassName="p-0">
          <TextArea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="粘贴 JSON…"
            className="min-h-[420px] rounded-none border-0"
          />
        </Panel>
        <Panel
          title={`结果${count ? ` · ${count} 条` : ''}`}
          actions={<CopyButton text={out} />}
          bodyClassName={err ? 'p-3' : 'p-0'}
        >
          {err ? (
            <Alert>{err}</Alert>
          ) : (
            <TextArea readOnly value={out} placeholder="命中的内容会显示在这里" className="min-h-[420px] rounded-none border-0" />
          )}
        </Panel>
      </div>
    </ToolShell>
  )
}
