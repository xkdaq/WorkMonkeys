import { useMemo, useState } from 'react'
import ToolShell from '../../../components/ToolShell'
import {
  Alert,
  Button,
  ClearButton,
  CopyButton,
  KV,
  Panel,
  Segmented,
  TextArea,
  Toolbar,
} from '../../../components/ui'
import { errText } from '../../../lib/codec'

type Dir = 'enc' | 'dec'
type Scope = 'component' | 'uri'

const SAMPLE = 'https://api.example.com/v1/search?q=打工的猴子&tags=android,web&page=2#result'

export default function UrlCodec() {
  const [dir, setDir] = useState<Dir>('enc')
  const [scope, setScope] = useState<Scope>('component')
  const [input, setInput] = useState('')

  const { out, err } = useMemo(() => {
    if (!input) return { out: '', err: '' }
    try {
      if (dir === 'enc') {
        return { out: scope === 'component' ? encodeURIComponent(input) : encodeURI(input), err: '' }
      }
      return { out: scope === 'component' ? decodeURIComponent(input) : decodeURI(input), err: '' }
    } catch (e) {
      return { out: '', err: `${errText(e)}（多半是出现了单独的 % 或非法转义序列）` }
    }
  }, [input, dir, scope])

  /** 输入看起来是完整 URL 时，顺手拆开各段 */
  const parsed = useMemo(() => {
    const text = (dir === 'dec' ? out || input : input).trim()
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) return null
    try {
      const u = new URL(text)
      return { u, params: [...u.searchParams.entries()] }
    } catch {
      return null
    }
  }, [input, out, dir])

  return (
    <ToolShell title="URL 编解码" desc="encodeURIComponent 与 encodeURI 两种口径；识别到完整 URL 时会顺带拆解各段。">
      <Toolbar>
        <Segmented
          value={dir}
          onChange={setDir}
          options={[
            { value: 'enc', label: '编码' },
            { value: 'dec', label: '解码' },
          ]}
        />
        <Segmented
          value={scope}
          onChange={setScope}
          options={[
            { value: 'component', label: 'Component（转义 /?&=）' },
            { value: 'uri', label: 'URI（保留分隔符）' },
          ]}
        />
        <div className="flex-1" />
        <Button size="sm" onClick={() => setInput(SAMPLE)}>
          示例
        </Button>
      </Toolbar>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="输入" actions={<ClearButton onClick={() => setInput('')} />} bodyClassName="p-0">
          <TextArea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="粘贴 URL 或参数值…"
            className="min-h-[220px] rounded-none border-0"
          />
        </Panel>
        <Panel title="结果" actions={<CopyButton text={out} />} bodyClassName={err ? 'p-3' : 'p-0'}>
          {err ? <Alert>{err}</Alert> : <TextArea readOnly value={out} className="min-h-[220px] rounded-none border-0" />}
        </Panel>
      </div>

      {parsed && (
        <Panel title="URL 拆解">
          <KV k="protocol" v={parsed.u.protocol} />
          <KV k="host" v={parsed.u.host} />
          <KV k="pathname" v={parsed.u.pathname} />
          <KV k="hash" v={parsed.u.hash || '—'} />
          {parsed.params.length > 0 && (
            <div className="mt-3">
              <div className="mb-1.5 text-xs font-medium text-muted">查询参数 · {parsed.params.length} 个</div>
              <div className="overflow-x-auto rounded-lg border border-line">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-2 text-muted">
                    <tr>
                      <th className="px-3 py-2 font-medium">Key</th>
                      <th className="px-3 py-2 font-medium">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsed.params.map(([k, v], i) => (
                      <tr key={`${k}-${i}`} className="border-t border-line">
                        <td className="px-3 py-1.5 font-mono">{k}</td>
                        <td className="px-3 py-1.5 font-mono break-all">{v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Panel>
      )}
    </ToolShell>
  )
}
