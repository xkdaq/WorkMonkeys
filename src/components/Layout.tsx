import { useMemo, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import type { ReactNode } from 'react'
import { ChevronDown, ChevronsDownUp, ChevronsUpDown, House, Menu, Moon, Search, Sun, X } from 'lucide-react'
import { GROUPS, TOOLS, searchTools } from '../lib/tools'
import type { GroupId } from '../lib/tools'
import { useTheme } from '../lib/theme'
import { loadCollapsed, saveCollapsed } from '../lib/prefs'
import { cx } from './ui'

function Brand({ onClick }: { onClick?: () => void }) {
  return (
    <Link to="/" onClick={onClick} className="flex items-center gap-2.5 text-fg no-underline">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-sm font-black text-brand-fg">
        W
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-sm font-bold">WorkMonkeys</span>
        <span className="text-[11px] text-muted">开发者工具箱</span>
      </span>
    </Link>
  )
}

const NO_COLLAPSE: Set<GroupId> = new Set()

function Sidebar({
  collapsed,
  onToggleGroup,
  onToggleAll,
  onNavigate,
}: {
  collapsed: Set<GroupId>
  onToggleGroup: (id: GroupId) => void
  onToggleAll: () => void
  onNavigate?: () => void
}) {
  const [q, setQ] = useState('')
  const hits = useMemo(() => searchTools(q), [q])
  const hitIds = useMemo(() => new Set(hits.map((t) => t.id)), [hits])

  // 搜索时忽略折叠状态，否则结果会被藏在收起的分组里
  const searching = q.trim().length > 0
  const effective = searching ? NO_COLLAPSE : collapsed
  const allCollapsed = collapsed.size === GROUPS.length

  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden p-3">
      <div className="flex items-center gap-1.5">
        <div className="relative min-w-0 flex-1">
          <Search size={15} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜索工具…"
            className="h-9 w-full rounded-lg border border-line bg-surface pr-2.5 pl-8 text-sm outline-none focus:border-brand/70"
          />
        </div>
        <button
          type="button"
          onClick={onToggleAll}
          title={allCollapsed ? '展开全部分组' : '收起全部分组'}
          className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-lg border border-line text-muted hover:text-fg"
        >
          {allCollapsed ? <ChevronsUpDown size={15} /> : <ChevronsDownUp size={15} />}
        </button>
      </div>

      <nav className="-mr-1 flex flex-1 flex-col overflow-y-auto pr-1">
        {GROUPS.map((g, gi) => {
          const items = TOOLS.filter((t) => t.group === g.id && hitIds.has(t.id))
          if (!items.length) return null
          const isCollapsed = effective.has(g.id)
          return (
            <div key={g.id} className={cx(gi > 0 && 'mt-3')}>
              {/* 分组标题：刻意做小做淡，只当作分区标签，不与工具项争视线 */}
              <button
                type="button"
                onClick={() => onToggleGroup(g.id)}
                aria-expanded={!isCollapsed}
                className="flex w-full cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-muted/70 transition-colors hover:bg-surface-2 hover:text-fg"
              >
                <ChevronDown
                  size={12}
                  className={cx('shrink-0 opacity-70 transition-transform', isCollapsed && '-rotate-90')}
                />
                <span className="min-w-0 flex-1 truncate text-left text-[11px] font-semibold tracking-[0.06em]">
                  {g.name}
                </span>
                <span className="shrink-0 text-[10px] tabular-nums opacity-60">{items.length}</span>
              </button>
              {!isCollapsed && (
                /* 左侧竖线 + 缩进，把归属关系画出来 */
                <ul className="mt-1 ml-3 flex flex-col gap-px border-l border-muted/25 pl-1.5">
                  {items.map((t) => (
                    <li key={t.id}>
                      <NavLink
                        to={`/t/${t.id}`}
                        onClick={onNavigate}
                        className={({ isActive }) =>
                          cx(
                            'flex items-center gap-2 rounded-md px-2 py-[5px] text-[13px] no-underline transition-colors',
                            isActive
                              ? 'bg-brand/12 font-medium text-brand'
                              : 'text-fg/75 hover:bg-surface-2 hover:text-fg',
                          )
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <t.icon size={15} className={cx('shrink-0', isActive ? 'opacity-100' : 'opacity-60')} />
                            <span className="truncate">{t.name}</span>
                          </>
                        )}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        })}
        {!hits.length && <div className="px-2 py-6 text-center text-xs text-muted">没有匹配的工具</div>}
      </nav>

      {/* 版本号常驻左下角：跟着侧栏底部走，不随工具列表滚动 */}
      <footer className="shrink-0 border-t border-line px-1.5 pt-2 text-[11px] tabular-nums text-muted/70">
        v{__APP_VERSION__}
      </footer>
    </div>
  )
}

export default function Layout({ children }: { children: ReactNode }) {
  const { theme, toggle } = useTheme()
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)

  const [collapsed, setCollapsed] = useState<Set<GroupId>>(loadCollapsed)

  const toggleGroup = (id: GroupId) => {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      saveCollapsed(next)
      return next
    })
  }

  const toggleAll = () => {
    setCollapsed((prev) => {
      const next = prev.size === GROUPS.length ? new Set<GroupId>() : new Set(GROUPS.map((g) => g.id))
      saveCollapsed(next)
      return next
    })
  }

  const sidebarProps = { collapsed, onToggleGroup: toggleGroup, onToggleAll: toggleAll }

  return (
    <div className="flex h-full">
      {/* 桌面侧边栏 */}
      <aside className="hidden w-64 shrink-0 border-r border-line bg-surface/60 lg:flex lg:flex-col">
        <div className="flex h-14 items-center border-b border-line px-4">
          <Brand />
        </div>
        <div className="min-h-0 flex-1">
          <Sidebar {...sidebarProps} />
        </div>
      </aside>

      {/* 移动端抽屉 */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            aria-label="关闭菜单"
            className="absolute inset-0 h-full w-full cursor-default bg-black/50"
            onClick={close}
          />
          <div className="absolute top-0 left-0 flex h-full w-72 flex-col border-r border-line bg-surface">
            <div className="flex h-14 items-center justify-between border-b border-line px-4">
              <Brand onClick={close} />
              <button onClick={close} className="cursor-pointer text-muted hover:text-fg">
                <X size={18} />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <Sidebar {...sidebarProps} onNavigate={close} />
            </div>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface/60 px-4 backdrop-blur">
          <button
            onClick={() => setOpen(true)}
            aria-label="打开菜单"
            className="cursor-pointer text-muted hover:text-fg lg:hidden"
          >
            <Menu size={20} />
          </button>
          <div className="lg:hidden">
            <Brand />
          </div>
          <div className="flex-1" />
          <Link
            to="/"
            title="回到首页"
            className="grid h-9 w-9 place-items-center rounded-lg text-muted no-underline hover:bg-surface-2 hover:text-fg"
          >
            <House size={17} />
          </Link>
          <button
            onClick={toggle}
            title={theme === 'dark' ? '切换到浅色' : '切换到深色'}
            className="grid h-9 w-9 cursor-pointer place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg"
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  )
}
