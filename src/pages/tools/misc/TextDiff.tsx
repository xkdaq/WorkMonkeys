import { useMemo, useState } from 'react'
import { diffChars, diffLines, diffWords } from 'diff'
import ToolShell from '../../../components/ToolShell'
import { Button, CopyButton, Panel, Segmented, TextArea, Toolbar } from '../../../components/ui'

type Granularity = 'line' | 'word' | 'char'

const LEFT_SAMPLE = `retrofit 版本 2.9.0
超时时间 15 秒
重试次数 2
日志级别 BODY`

const RIGHT_SAMPLE = `retrofit 版本 2.11.0
超时时间 20 秒
重试次数 2
日志级别 BASIC
新增：域名下发兜底`

export default function TextDiff() {
  const [left, setLeft] = useState('')
  const [right, setRight] = useState('')
  const [gran, setGran] = useState<Granularity>('line')
  const [ignoreCase, setIgnoreCase] = useState(false)
  const [ignoreWs, setIgnoreWs] = useState(false)

  const parts = useMemo(() => {
    const opts = { ignoreCase }
    if (gran === 'line') return diffLines(left, right, { ...opts, ignoreWhitespace: ignoreWs })
    if (gran === 'word') return diffWords(left, right, opts)
    return diffChars(left, right, opts)
  }, [left, right, gran, ignoreCase, ignoreWs])

  const stats = useMemo(() => {
    let added = 0
    let removed = 0
    for (const p of parts) {
      if (p.added) added += p.count ?? 0
      else if (p.removed) removed += p.count ?? 0
    }
    return { added, removed }
  }, [parts])

  const unified = useMemo(
    () =>
      parts
        .map((p) => {
          const mark = p.added ? '+' : p.removed ? '-' : ' '
          return p.value
            .split('\n')
            .filter((l, i, arr) => !(i === arr.length - 1 && l === ''))
            .map((l) => `${mark} ${l}`)
            .join('\n')
        })
        .filter(Boolean)
        .join('\n'),
    [parts],
  )

  const changed = stats.added > 0 || stats.removed > 0

  return (
    <ToolShell title="文本对比 Diff" desc="按行、词或字符对比两段文本。行模式适合配置和日志，词模式适合文案。">
      <Toolbar>
        <Segmented
          value={gran}
          onChange={setGran}
          options={[
            { value: 'line', label: '按行' },
            { value: 'word', label: '按词' },
            { value: 'char', label: '按字符' },
          ]}
        />
        <label className="flex h-9 cursor-pointer items-center gap-2 text-xs text-muted select-none">
          <input type="checkbox" checked={ignoreCase} onChange={(e) => setIgnoreCase(e.target.checked)} />
          忽略大小写
        </label>
        {gran === 'line' && (
          <label className="flex h-9 cursor-pointer items-center gap-2 text-xs text-muted select-none">
            <input type="checkbox" checked={ignoreWs} onChange={(e) => setIgnoreWs(e.target.checked)} />
            忽略空白
          </label>
        )}
        <div className="flex-1" />
        <Button
          size="sm"
          onClick={() => {
            setLeft(LEFT_SAMPLE)
            setRight(RIGHT_SAMPLE)
          }}
        >
          示例
        </Button>
        <Button
          size="sm"
          onClick={() => {
            setLeft(right)
            setRight(left)
          }}
        >
          左右互换
        </Button>
      </Toolbar>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="原文本" bodyClassName="p-0">
          <TextArea value={left} onChange={(e) => setLeft(e.target.value)} className="min-h-[200px] rounded-none border-0" />
        </Panel>
        <Panel title="新文本" bodyClassName="p-0">
          <TextArea value={right} onChange={(e) => setRight(e.target.value)} className="min-h-[200px] rounded-none border-0" />
        </Panel>
      </div>

      <Panel
        title={
          <span className="flex items-center gap-3">
            对比结果
            {changed ? (
              <span className="text-xs font-normal">
                <span className="text-ok">+{stats.added}</span> <span className="text-err">−{stats.removed}</span>
              </span>
            ) : (
              <span className="text-xs font-normal text-muted">两侧内容一致</span>
            )}
          </span>
        }
        actions={<CopyButton text={unified} />}
        bodyClassName="p-0"
      >
        <pre className="max-h-[460px] overflow-auto p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
          {parts.map((p, i) => (
            <span
              key={i}
              className={
                p.added
                  ? 'bg-ok/15 text-ok'
                  : p.removed
                    ? 'bg-err/15 text-err line-through decoration-err/50'
                    : 'text-muted'
              }
            >
              {p.value}
            </span>
          ))}
        </pre>
      </Panel>
    </ToolShell>
  )
}
