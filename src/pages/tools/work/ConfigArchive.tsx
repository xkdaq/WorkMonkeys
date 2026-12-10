import { useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, FileDown, LogOut, RefreshCw, Search, Trash } from 'lucide-react'
import { Alert, Button, CopyButton, Input, Panel, cx } from '../../../components/ui'
import { StoreError, deleteConfig, formatTime, getConfig, listConfigs } from '../../../lib/config-store'
import type { StoredConfig, StoredSummary } from '../../../lib/config-store'

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** 把搜索词在文本里标亮，让人一眼看出为什么搜到了这条 */
function Highlight({ text, terms }: { text: string; terms: string[] }) {
  if (!terms.length) return <>{text}</>
  const parts = text.split(new RegExp(`(${terms.map(escapeRe).join('|')})`, 'gi'))
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <mark key={i} className="rounded bg-brand/15 px-0.5 text-fg">
            {p}
          </mark>
        ) : (
          p
        ),
      )}
    </>
  )
}

/** 版本号从旧到新数：v1 是第一次保存 */
const versionNo = (count: number, index: number) => `v${count - index}`

export default function ConfigArchive({
  token,
  onToken,
  refreshKey,
  onLoad,
}: {
  token: string
  onToken: (token: string) => void
  /** 页面上保存成功后加一，触发列表刷新 */
  refreshKey: number
  onLoad: (content: string, label: string) => void
}) {
  const [draft, setDraft] = useState('')
  const [q, setQ] = useState('')
  const [items, setItems] = useState<StoredSummary[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [tick, setTick] = useState(0)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [detail, setDetail] = useState<StoredConfig | null>(null)
  const reqId = useRef(0)

  const terms = q.toLowerCase().split(/\s+/).filter(Boolean)

  function fail(e: unknown) {
    if (e instanceof StoreError && e.status === 401) {
      onToken('')
      setErr('口令不对，重新输入')
    } else {
      setErr(e instanceof Error ? e.message : String(e))
    }
  }

  // 列表 / 搜索：输入停 250ms 再查，避免每敲一个字就请求一次
  useEffect(() => {
    if (!token) return
    const id = ++reqId.current
    const timer = window.setTimeout(
      async () => {
        setLoading(true)
        try {
          const list = await listConfigs(token, q)
          if (id !== reqId.current) return
          setItems(list)
          setErr('')
        } catch (e) {
          if (id !== reqId.current) return
          if (e instanceof StoreError && e.status === 401) {
            onToken('')
            setErr('口令不对，重新输入')
          } else {
            setErr(e instanceof Error ? e.message : String(e))
          }
        } finally {
          if (id === reqId.current) setLoading(false)
        }
      },
      q ? 250 : 0,
    )
    return () => window.clearTimeout(timer)
  }, [token, q, refreshKey, tick, onToken])

  async function toggleHistory(id: string) {
    if (expanded === id) {
      setExpanded(null)
      return
    }
    setExpanded(id)
    setDetail(null)
    try {
      setDetail(await getConfig(token, id))
    } catch (e) {
      fail(e)
    }
  }

  async function remove(item: StoredSummary) {
    const ok = window.confirm(`删除 ${item.id} 的全部 ${item.versionCount} 个版本？删除后不能恢复。`)
    if (!ok) return
    try {
      await deleteConfig(token, item.id)
      if (expanded === item.id) setExpanded(null)
      setTick((t) => t + 1)
    } catch (e) {
      fail(e)
    }
  }

  function submitToken() {
    const t = draft.trim()
    if (!t) return
    setErr('')
    setDraft('')
    onToken(t)
  }

  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          服务器存档
          {token && items && <span className="text-xs font-normal text-muted">{items.length} 个</span>}
        </span>
      }
      actions={
        token ? (
          <>
            <Button size="sm" variant="ghost" onClick={() => setTick((t) => t + 1)} disabled={loading} title="刷新">
              <RefreshCw size={14} className={cx(loading && 'animate-spin')} />
              刷新
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onToken('')} title="清掉本机记住的口令">
              <LogOut size={14} />
              退出
            </Button>
          </>
        ) : null
      }
      bodyClassName={token ? 'p-0' : 'p-3'}
    >
      {!token ? (
        <div className="flex flex-col gap-2">
          <div className="flex max-w-md gap-2">
            <Input
              type="password"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitToken()}
              placeholder="输入存档口令"
              autoComplete="current-password"
            />
            <Button variant="primary" onClick={submitToken} className="shrink-0">
              确定
            </Button>
          </div>
          {err && <Alert>{err}</Alert>}
          <p className="text-xs text-muted">口令只保存在这台电脑的浏览器里，点「退出」可清除。</p>
        </div>
      ) : (
        <div className="flex flex-col">
          <div className="border-b border-line p-3">
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="搜包名、应用名、域名、密钥……空格隔开多个词，要同时命中"
                className="pl-8"
              />
            </div>
          </div>

          {err && (
            <div className="p-3">
              <Alert>{err}</Alert>
            </div>
          )}

          {items && items.length === 0 && (
            <div className="py-10 text-center text-sm text-muted">
              {q.trim() ? '没有匹配的配置' : '还没有存档，生成后点配置文本上的「保存」'}
            </div>
          )}

          {items?.map((item) => {
            const open = expanded === item.id
            const olderOnly = item.matches && item.matches.every((m) => m.version > 0)
            return (
              <div key={item.id} className="border-b border-line last:border-b-0">
                <div className="flex flex-wrap items-start gap-x-3 gap-y-1 px-3 py-2">
                  <button
                    type="button"
                    onClick={() => void toggleHistory(item.id)}
                    className="mt-0.5 cursor-pointer text-muted hover:text-fg"
                    title={open ? '收起历史版本' : '展开历史版本'}
                    aria-label={open ? '收起历史版本' : '展开历史版本'}
                  >
                    {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-mono text-sm break-all">
                        <Highlight text={item.id} terms={terms} />
                      </span>
                      {item.appName && (
                        <span className="text-xs text-muted">
                          <Highlight text={item.appName} terms={terms} />
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted">
                      {formatTime(item.updatedAt)} · {item.versionCount} 个版本
                      {olderOnly && item.matches && (
                        <span className="text-warn">
                          {' '}
                          · 只在历史版本 {item.matches.map((m) => versionNo(item.versionCount, m.version)).join('、')} 里命中
                        </span>
                      )}
                    </div>
                    {item.matches?.[0]?.lines.length ? (
                      <div className="mt-1 flex flex-col font-mono text-xs break-all text-muted">
                        {item.matches[0].lines.map((l, i) => (
                          <span key={i}>
                            <Highlight text={l} terms={terms} />
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button size="sm" variant="ghost" onClick={() => onLoad(item.content, item.id)} title="载入最新版本到配置文本">
                      <FileDown size={14} />
                      载入
                    </Button>
                    <CopyButton text={item.content} />
                    <Button size="sm" variant="ghost" onClick={() => void remove(item)} title="删除这个包的全部版本">
                      <Trash size={14} />
                    </Button>
                  </div>
                </div>

                {open && (
                  <div className="border-t border-line bg-surface-2 px-3 py-2 pl-9">
                    {!detail ? (
                      <div className="py-2 text-xs text-muted">加载中…</div>
                    ) : (
                      detail.versions.map((v, i) => {
                        const label = versionNo(detail.versions.length, i)
                        const hit = item.matches?.some((m) => m.version === i)
                        return (
                          <div key={v.savedAt + i} className="flex items-center gap-3 py-1 text-xs">
                            <span className="w-10 font-mono">{label}</span>
                            <span className="text-muted">{formatTime(v.savedAt)}</span>
                            {i === 0 && <span className="text-brand">最新</span>}
                            {hit && <span className="text-warn">命中</span>}
                            <div className="flex-1" />
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => onLoad(v.content, `${item.id} ${label}`)}
                              title="载入这个版本到配置文本"
                            >
                              <FileDown size={14} />
                              载入
                            </Button>
                            <CopyButton text={v.content} />
                          </div>
                        )
                      })
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </Panel>
  )
}
