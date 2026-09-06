import { useMemo, useState } from 'react'
import ToolShell from '../../../components/ToolShell'
import {
  Alert,
  Button,
  CopyButton,
  Empty,
  KV,
  Panel,
  Segmented,
  TextArea,
  Toolbar,
} from '../../../components/ui'
import {
  javaHashCode,
  javaHashCodeSteps,
  toBinary32,
  toHex32,
  toUnsigned32,
} from '../../../lib/hashcode'

type Mode = 'single' | 'batch'

/** 逐字符推演最多展示这么多个字符，再长就只是刷屏 */
const STEP_LIMIT = 24

/**
 * 控制字符打印不出来，代理对的半个 char 单独拿出来也不是合法字符（浏览器画成 <?>），
 * 统一转成 \uXXXX —— 这也正是 Java 里看到这些 char 的样子。
 */
function visible(ch: string): string {
  const c = ch.charCodeAt(0)
  if (ch === '\n') return '\\n'
  if (ch === '\r') return '\\r'
  if (ch === '\t') return '\\t'
  if (ch === ' ') return '␣'
  const escape = c < 0x20 || c === 0x7f || (c >= 0xd800 && c <= 0xdfff)
  return escape ? `\\u${c.toString(16).toUpperCase().padStart(4, '0')}` : ch
}

export default function HashCodeTool() {
  const [mode, setMode] = useState<Mode>('single')
  const [single, setSingle] = useState('hello')
  const [batch, setBatch] = useState('')

  const info = useMemo(() => {
    const h = javaHashCode(single)
    return {
      h,
      unsigned: toUnsigned32(h),
      hex: toHex32(h),
      binary: toBinary32(h),
      units: single.length,
      // 有代理对（emoji 等）时，char 数和实际字符数对不上，值得提一句
      points: [...single].length,
      steps: javaHashCodeSteps(single, STEP_LIMIT),
    }
  }, [single])

  const rows = useMemo(() => {
    const lines = batch.split('\n').filter((l) => l.length > 0)
    return lines.map((s) => ({ s, h: javaHashCode(s) }))
  }, [batch])

  /** hashCode 冲突是常态（经典的 "Aa" 和 "BB"），拿它当唯一键之前得知道 */
  const collisions = useMemo(() => {
    const byHash = new Map<number, Set<string>>()
    for (const r of rows) {
      const set = byHash.get(r.h) ?? new Set<string>()
      set.add(r.s)
      byHash.set(r.h, set)
    }
    return [...byHash.entries()].filter(([, set]) => set.size > 1).map(([h, set]) => ({ h, list: [...set] }))
  }, [rows])

  const tsv = useMemo(() => rows.map((r) => `${r.s}\t${r.h}`).join('\n'), [rows])

  return (
    <ToolShell
      title="HashCode 生成"
      desc="按 Java String.hashCode() 的算法算哈希：h = 31 * h + char，在 32 位有符号整数上溢出回绕，空串为 0。结果与 JVM 完全一致。"
    >
      <Toolbar>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'single', label: '单个字符串' },
            { value: 'batch', label: '批量' },
          ]}
        />
      </Toolbar>

      {mode === 'single' ? (
        <>
          <Panel title="输入字符串">
            <TextArea
              value={single}
              onChange={(e) => setSingle(e.target.value)}
              rows={3}
              placeholder="要计算的字符串，可以带换行"
            />
            <p className="mt-2 text-xs text-muted">
              长度 {info.units} 个 char（UTF-16 code unit，等于 Java 的 String.length()）
              {info.points !== info.units && ` · 肉眼看是 ${info.points} 个字符，emoji 这类按代理对占两个 char`}
            </p>
          </Panel>

          <Panel
            title="结果"
            actions={<CopyButton text={String(info.h)} label="复制十进制" />}
          >
            <div className="py-4 text-center font-mono text-4xl font-bold break-all text-brand">{info.h}</div>
            <div className="mt-2">
              <KV k="十进制（Java 返回值）" v={<Row text={String(info.h)} />} />
              <KV k="无符号 32 位" v={<Row text={String(info.unsigned)} />} />
              <KV k="十六进制" v={<Row text={`0x${info.hex.toUpperCase()}`} />} />
              <KV k="二进制" v={<Row text={info.binary} />} />
            </div>
          </Panel>

          {info.steps.length > 0 && (
            <Panel title="逐字符推演" bodyClassName="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-2 text-muted">
                    <tr>
                      <th className="w-8 px-3 py-2 text-right font-medium">#</th>
                      <th className="px-3 py-2 font-medium">char</th>
                      <th className="px-3 py-2 font-medium">code</th>
                      <th className="px-3 py-2 font-medium">h = 31 * h + code</th>
                    </tr>
                  </thead>
                  <tbody>
                    {info.steps.map((s) => (
                      <tr key={s.index} className="border-t border-line">
                        <td className="px-3 py-1.5 text-right tabular-nums text-muted">{s.index}</td>
                        <td className="px-3 py-1.5 font-mono whitespace-nowrap">{visible(s.char)}</td>
                        <td className="px-3 py-1.5 font-mono tabular-nums">{s.code}</td>
                        <td className="px-3 py-1.5 font-mono tabular-nums">{s.hash}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {info.units > STEP_LIMIT && (
                <p className="border-t border-line px-3 py-2 text-xs text-muted">
                  只展示前 {STEP_LIMIT} 个字符，上面的结果仍是整串算完的值。
                </p>
              )}
            </Panel>
          )}
        </>
      ) : (
        <>
          <Panel title="每行一个字符串">
            <TextArea
              value={batch}
              onChange={(e) => setBatch(e.target.value)}
              rows={8}
              placeholder={'user_id\ndevice_id\npackage_name'}
            />
            <p className="mt-2 text-xs text-muted">空行会被跳过；行内的空格保留参与计算。</p>
          </Panel>

          {collisions.length > 0 && (
            <Alert kind="warn">
              {`有 ${collisions.length} 组字符串算出了相同的 hashCode，别拿它当唯一键：\n` +
                collisions.map((c) => `  ${c.h} ← ${c.list.join(', ')}`).join('\n')}
            </Alert>
          )}

          <Panel
            title={`结果 · ${rows.length} 条`}
            actions={rows.length > 0 ? <CopyButton text={tsv} label="复制为两列" /> : null}
            bodyClassName={rows.length ? 'p-0' : undefined}
          >
            {rows.length === 0 ? (
              <Empty>上面每行填一个字符串，这里会实时出结果</Empty>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-2 text-muted">
                    <tr>
                      <th className="w-8 px-3 py-2 text-right font-medium">#</th>
                      <th className="px-3 py-2 font-medium">字符串</th>
                      <th className="px-3 py-2 font-medium">hashCode</th>
                      <th className="px-3 py-2 font-medium">无符号</th>
                      <th className="px-3 py-2 font-medium">十六进制</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={`${r.s}-${i}`} className="border-t border-line">
                        <td className="px-3 py-1.5 text-right tabular-nums text-muted">{i + 1}</td>
                        <td className="px-3 py-1.5 font-mono break-all">{r.s}</td>
                        <td className="px-3 py-1.5 font-mono tabular-nums whitespace-nowrap">{r.h}</td>
                        <td className="px-3 py-1.5 font-mono tabular-nums whitespace-nowrap text-muted">
                          {toUnsigned32(r.h)}
                        </td>
                        <td className="px-3 py-1.5 font-mono whitespace-nowrap text-muted">
                          0x{toHex32(r.h).toUpperCase()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          {rows.length === 0 && (
            <Toolbar>
              <Button size="sm" onClick={() => setBatch('Aa\nBB\nhello\n中文')}>
                填个示例
              </Button>
            </Toolbar>
          )}
        </>
      )}
    </ToolShell>
  )
}

function Row({ text }: { text: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className="min-w-0 break-all">{text}</span>
      <CopyButton text={text} label="" />
    </span>
  )
}
