import { useMemo, useState } from 'react'
import ToolShell from '../../../components/ToolShell'
import {
  Alert,
  Button,
  ClearButton,
  CopyButton,
  DownloadButton,
  Input,
  Panel,
  Segmented,
  TextArea,
  Toolbar,
} from '../../../components/ui'
import { SAMPLE_JSON, describeJsonError } from '../../../lib/json'
import { jsonToTs } from '../../../lib/json2ts'

export default function JsonToTs() {
  const [input, setInput] = useState('')
  const [rootName, setRootName] = useState('Root')
  const [style, setStyle] = useState<'interface' | 'type'>('interface')
  const [keepNull, setKeepNull] = useState(true)
  const [exported, setExported] = useState(true)

  const { out, err } = useMemo(() => {
    const text = input.trim()
    if (!text) return { out: '', err: '' }
    try {
      const value: unknown = JSON.parse(text)
      return { out: jsonToTs(value, { rootName: rootName || 'Root', style, keepNull, exported }), err: '' }
    } catch (e) {
      return { out: '', err: describeJsonError(text, e) }
    }
  }, [input, rootName, style, keepNull, exported])

  return (
    <ToolShell
      title="JSON → TypeScript"
      desc="按 JSON 样本推导类型定义。数组里多个对象会合并字段，只在部分元素出现的键标为可选。"
    >
      <Toolbar>
        <label className="flex items-center gap-2 text-xs text-muted">
          根类型名
          <Input value={rootName} onChange={(e) => setRootName(e.target.value)} className="h-8 w-36" />
        </label>
        <Segmented
          value={style}
          onChange={setStyle}
          options={[
            { value: 'interface', label: 'interface' },
            { value: 'type', label: 'type' },
          ]}
        />
        <label className="flex h-9 cursor-pointer items-center gap-2 text-xs text-muted select-none">
          <input type="checkbox" checked={keepNull} onChange={(e) => setKeepNull(e.target.checked)} />
          保留 null
        </label>
        <label className="flex h-9 cursor-pointer items-center gap-2 text-xs text-muted select-none">
          <input type="checkbox" checked={exported} onChange={(e) => setExported(e.target.checked)} />
          export
        </label>
        <div className="flex-1" />
        <Button size="sm" onClick={() => setInput(SAMPLE_JSON)}>
          示例
        </Button>
      </Toolbar>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="JSON 样本" actions={<ClearButton onClick={() => setInput('')} />} bodyClassName="p-0">
          <TextArea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="粘贴接口返回的 JSON…"
            className="min-h-[440px] rounded-none border-0"
          />
        </Panel>
        <Panel
          title="TypeScript"
          actions={
            <>
              <CopyButton text={out} />
              <DownloadButton filename={`${rootName || 'root'}.ts`} text={out} />
            </>
          }
          bodyClassName={err ? 'p-3' : 'p-0'}
        >
          {err ? <Alert>{err}</Alert> : <TextArea readOnly value={out} className="min-h-[440px] rounded-none border-0" />}
        </Panel>
      </div>
    </ToolShell>
  )
}
