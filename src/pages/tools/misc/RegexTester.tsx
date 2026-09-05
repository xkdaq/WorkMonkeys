import { Fragment, useMemo, useState } from 'react'
import ToolShell from '../../../components/ToolShell'
import { Alert, Button, CopyButton, Input, Panel, TextArea, Toolbar } from '../../../components/ui'
import { errText } from '../../../lib/codec'

const FLAGS: Array<{ f: string; label: string }> = [
  { f: 'g', label: '全局' },
  { f: 'i', label: '忽略大小写' },
  { f: 'm', label: '多行 ^$' },
  { f: 's', label: '. 匹配换行' },
  { f: 'u', label: 'Unicode' },
  { f: 'y', label: '粘性' },
]

interface Hit {
  index: number
  text: string
  groups: string[]
  named: Record<string, string>
}

const SAMPLE_TEXT = `订单 A20240612-0001 金额 128.50 元，手机号 13800138000
订单 B20240613-0002 金额 99.00 元，手机号 13900139000
邮箱 dev@workmonkeys.io，备用 ops@example.com`

export default function RegexTester() {
  const [pattern, setPattern] = useState('')
  const [flags, setFlags] = useState('gm')
  const [text, setText] = useState('')
  const [replacement, setReplacement] = useState('')

  const { hits, err, re } = useMemo(() => {
    if (!pattern) return { hits: [] as Hit[], err: '', re: null as RegExp | null }
    try {
      const rx = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g')
      const out: Hit[] = []
      let m: RegExpExecArray | null
      let guard = 0
      while ((m = rx.exec(text)) !== null && guard++ < 5000) {
        out.push({
          index: m.index,
          text: m[0],
          groups: m.slice(1).map((g) => g ?? ''),
          named: { ...(m.groups ?? {}) } as Record<string, string>,
        })
        if (m[0] === '') rx.lastIndex++ // 防止零宽匹配死循环
      }
      return { hits: out, err: '', re: new RegExp(pattern, flags) }
    } catch (e) {
      return { hits: [], err: errText(e), re: null }
    }
  }, [pattern, flags, text])

  const replaced = useMemo(() => {
    if (!re || !text) return ''
    try {
      return text.replace(new RegExp(pattern, flags.includes('g') ? flags : flags + 'g'), replacement)
    } catch (e) {
      return errText(e)
    }
  }, [re, text, pattern, flags, replacement])

  /** 把命中片段套上高亮 */
  const highlighted = useMemo(() => {
    if (!hits.length) return null
    const nodes: Array<{ t: string; hit: boolean }> = []
    let cursor = 0
    for (const h of hits) {
      if (h.index > cursor) nodes.push({ t: text.slice(cursor, h.index), hit: false })
      nodes.push({ t: h.text, hit: true })
      cursor = h.index + h.text.length
    }
    if (cursor < text.length) nodes.push({ t: text.slice(cursor), hit: false })
    return nodes
  }, [hits, text])

  const toggleFlag = (f: string) => setFlags((prev) => (prev.includes(f) ? prev.replace(f, '') : prev + f))

  return (
    <ToolShell title="正则测试" desc="边写边看命中结果、分组和替换效果。命中数上限 5000 条，零宽匹配已做防死循环处理。">
      <Panel title="表达式">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <span className="font-mono text-lg text-muted">/</span>
            <Input
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="\\d{4}-\\d{2}-\\d{2}"
              className="font-mono"
            />
            <span className="font-mono text-lg text-muted">/{flags}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FLAGS.map((f) => (
              <button
                key={f.f}
                type="button"
                onClick={() => toggleFlag(f.f)}
                className={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                  flags.includes(f.f)
                    ? 'border-brand bg-brand/12 text-brand'
                    : 'border-line text-muted hover:text-fg'
                }`}
              >
                <code className="font-mono">{f.f}</code> {f.label}
              </button>
            ))}
            <div className="flex-1" />
            <Button
              size="sm"
              onClick={() => {
                setPattern('(?<order>[A-Z]\\d{8})-(\\d{4})')
                setText(SAMPLE_TEXT)
              }}
            >
              示例
            </Button>
          </div>
        </div>
      </Panel>

      {err && <Alert>{err}</Alert>}

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="测试文本" bodyClassName="p-0">
          <TextArea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="粘贴要匹配的文本…"
            className="min-h-[220px] rounded-none border-0"
          />
        </Panel>
        <Panel title={`命中 ${hits.length} 处`} bodyClassName="p-3">
          {highlighted ? (
            <pre className="max-h-[220px] overflow-auto font-mono text-xs leading-relaxed whitespace-pre-wrap">
              {highlighted.map((n, i) =>
                n.hit ? (
                  <mark key={i} className="rounded bg-brand/30 px-0.5 text-fg">
                    {n.t}
                  </mark>
                ) : (
                  <Fragment key={i}>{n.t}</Fragment>
                ),
              )}
            </pre>
          ) : (
            <p className="py-6 text-center text-sm text-muted">还没有命中</p>
          )}
        </Panel>
      </div>

      {hits.length > 0 && (
        <Panel title="分组明细" bodyClassName="p-0">
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-surface-2 text-muted">
                <tr>
                  <th className="px-3 py-2 font-medium">#</th>
                  <th className="px-3 py-2 font-medium">位置</th>
                  <th className="px-3 py-2 font-medium">完整匹配</th>
                  <th className="px-3 py-2 font-medium">分组</th>
                </tr>
              </thead>
              <tbody>
                {hits.slice(0, 300).map((h, i) => (
                  <tr key={i} className="border-t border-line align-top">
                    <td className="px-3 py-1.5 text-muted">{i + 1}</td>
                    <td className="px-3 py-1.5 font-mono">{h.index}</td>
                    <td className="px-3 py-1.5 font-mono break-all">{h.text}</td>
                    <td className="px-3 py-1.5 font-mono break-all">
                      {h.groups.length === 0 && Object.keys(h.named).length === 0 ? (
                        <span className="text-muted">—</span>
                      ) : (
                        <div className="flex flex-col gap-0.5">
                          {h.groups.map((g, gi) => (
                            <span key={gi}>
                              <span className="text-muted">${gi + 1}</span> {g || '（空）'}
                            </span>
                          ))}
                          {Object.entries(h.named).map(([k, v]) => (
                            <span key={k}>
                              <span className="text-brand">?&lt;{k}&gt;</span> {v}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      <Panel title="替换预览" actions={<CopyButton text={replaced} />}>
        <div className="flex flex-col gap-2">
          <Toolbar>
            <Input
              value={replacement}
              onChange={(e) => setReplacement(e.target.value)}
              placeholder="替换成…支持 $1 $2 与 $<name>"
              className="font-mono"
            />
          </Toolbar>
          <TextArea readOnly value={replaced} className="min-h-[120px]" />
        </div>
      </Panel>
    </ToolShell>
  )
}
