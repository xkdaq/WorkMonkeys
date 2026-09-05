import { useMemo, useState } from 'react'
import cronstrue from 'cronstrue/i18n'
import ToolShell from '../../../components/ToolShell'
import { Alert, Button, CopyButton, Input, KV, Panel, Toolbar } from '../../../components/ui'
import { errText } from '../../../lib/codec'
import { nextRuns } from '../../../lib/cron'

const PRESETS: Array<[string, string]> = [
  ['*/5 * * * *', '每 5 分钟'],
  ['0 * * * *', '每小时整点'],
  ['0 9 * * 1-5', '工作日早 9 点'],
  ['30 2 * * *', '每天凌晨 2:30'],
  ['0 0 1 * *', '每月 1 号零点'],
  ['0 0 * * 0', '每周日零点'],
  ['0 0/30 9-18 * * ?', '6 位：工作时段每半小时'],
]

export default function CronTool() {
  const [expr, setExpr] = useState('0 9 * * 1-5')
  const [count, setCount] = useState(8)

  const desc = useMemo(() => {
    if (!expr.trim()) return { text: '', err: '' }
    try {
      return { text: cronstrue.toString(expr, { locale: 'zh_CN', use24HourTimeFormat: true }), err: '' }
    } catch (e) {
      return { text: '', err: errText(e) }
    }
  }, [expr])

  const runs = useMemo(() => {
    if (!expr.trim()) return { list: [] as Date[], err: '' }
    try {
      return { list: nextRuns(expr, count), err: '' }
    } catch (e) {
      return { list: [], err: errText(e) }
    }
  }, [expr, count])

  const fields = expr.trim().split(/\s+/)
  const labels = fields.length === 6 ? ['秒', '分', '时', '日', '月', '周'] : ['分', '时', '日', '月', '周']

  return (
    <ToolShell title="Cron 表达式" desc="解释表达式含义，并按本机时区推算接下来的执行时间。支持 5 位标准写法和 6 位（带秒）写法。">
      <Toolbar>
        <Input
          value={expr}
          onChange={(e) => setExpr(e.target.value)}
          placeholder="0 9 * * 1-5"
          className="max-w-md font-mono"
        />
        <label className="flex h-9 items-center gap-2 text-xs text-muted">
          预测条数
          <Input
            type="number"
            min={1}
            max={50}
            value={count}
            onChange={(e) => setCount(Math.min(50, Math.max(1, Number(e.target.value) || 1)))}
            className="w-20"
          />
        </label>
      </Toolbar>

      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map(([p, tip]) => (
          <Button key={p} size="sm" variant="ghost" title={tip} onClick={() => setExpr(p)}>
            <code className="font-mono text-[11px]">{p}</code>
            <span className="text-[11px] opacity-70">{tip}</span>
          </Button>
        ))}
      </div>

      {desc.err ? <Alert>{desc.err}</Alert> : desc.text ? <Alert kind="ok">{desc.text}</Alert> : null}

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="字段拆解">
          {fields.length === labels.length ? (
            fields.map((f, i) => <KV key={i} k={labels[i]} v={f} />)
          ) : (
            <p className="text-sm text-muted">需要 5 位或 6 位字段，当前是 {fields.length} 位。</p>
          )}
        </Panel>

        <Panel
          title={`接下来 ${runs.list.length} 次执行`}
          actions={<CopyButton text={runs.list.map((d) => d.toLocaleString('zh-CN')).join('\n')} />}
        >
          {runs.err ? (
            <Alert>{runs.err}</Alert>
          ) : (
            <ol className="flex flex-col gap-1">
              {runs.list.map((d, i) => (
                <li key={i} className="flex items-baseline gap-3 border-b border-line py-1 text-xs last:border-b-0">
                  <span className="w-6 shrink-0 text-muted">{i + 1}</span>
                  <code className="font-mono">{d.toLocaleString('zh-CN', { hour12: false })}</code>
                  <span className="text-muted">{['日', '一', '二', '三', '四', '五', '六'][d.getDay()]}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </ToolShell>
  )
}
