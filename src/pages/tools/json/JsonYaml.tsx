import { useMemo, useState } from 'react'
import { load, loadAll, dump } from 'js-yaml'
import { ArrowLeftRight } from 'lucide-react'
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
import { describeJsonError } from '../../../lib/json'

type Dir = 'j2y' | 'y2j'

const SAMPLE_YAML = `server:
  host: 0.0.0.0
  port: 8080
  tls: false
features:
  - login
  - payment
limits: { qps: 200, burst: 500 }
`

export default function JsonYaml() {
  const [dir, setDir] = useState<Dir>('j2y')
  const [input, setInput] = useState('')
  const [indent, setIndent] = useState(2)

  const { out, err } = useMemo(() => {
    const text = input.trim()
    if (!text) return { out: '', err: '' }
    try {
      if (dir === 'j2y') {
        const value: unknown = JSON.parse(text)
        return { out: dump(value, { indent, lineWidth: 120, noRefs: true }), err: '' }
      }
      const docs = loadAll(text)
      const value: unknown = docs.length > 1 ? docs : load(text)
      return { out: JSON.stringify(value, null, indent), err: '' }
    } catch (e) {
      const msg = dir === 'j2y' ? describeJsonError(text, e) : e instanceof Error ? e.message : String(e)
      return { out: '', err: msg }
    }
  }, [input, dir, indent])

  const swap = () => {
    if (out) setInput(out)
    setDir((d) => (d === 'j2y' ? 'y2j' : 'j2y'))
  }

  return (
    <ToolShell title="JSON ↔ YAML" desc="双向转换。YAML 侧支持多文档（--- 分隔），会转成 JSON 数组。">
      <Toolbar>
        <Segmented
          value={dir}
          onChange={setDir}
          options={[
            { value: 'j2y', label: 'JSON → YAML' },
            { value: 'y2j', label: 'YAML → JSON' },
          ]}
        />
        <Button size="sm" onClick={swap} title="把结果放回输入并反转方向">
          <ArrowLeftRight size={14} />
          对调
        </Button>
        <label className="flex h-9 items-center gap-2 text-xs text-muted">
          缩进
          <select
            value={indent}
            onChange={(e) => setIndent(Number(e.target.value))}
            className="h-8 cursor-pointer rounded-lg border border-line bg-surface px-2 text-xs outline-none focus:border-brand/70"
          >
            <option value={2}>2</option>
            <option value={4}>4</option>
          </select>
        </label>
        <div className="flex-1" />
        <Button size="sm" onClick={() => setInput(dir === 'j2y' ? '{"a":1,"b":[1,2],"c":{"d":true}}' : SAMPLE_YAML)}>
          示例
        </Button>
      </Toolbar>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel
          title={dir === 'j2y' ? 'JSON 输入' : 'YAML 输入'}
          actions={<ClearButton onClick={() => setInput('')} />}
          bodyClassName="p-0"
        >
          <TextArea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={dir === 'j2y' ? '粘贴 JSON…' : '粘贴 YAML…'}
            className="min-h-[420px] rounded-none border-0"
          />
        </Panel>
        <Panel
          title={dir === 'j2y' ? 'YAML 输出' : 'JSON 输出'}
          actions={
            <>
              <CopyButton text={out} />
              <DownloadButton filename={dir === 'j2y' ? 'out.yaml' : 'out.json'} text={out} />
            </>
          }
          bodyClassName={err ? 'p-3' : 'p-0'}
        >
          {err ? (
            <Alert>{err}</Alert>
          ) : (
            <TextArea readOnly value={out} className="min-h-[420px] rounded-none border-0" />
          )}
        </Panel>
      </div>
    </ToolShell>
  )
}
