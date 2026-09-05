import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Search } from 'lucide-react'
import { GROUPS, TOOLS, TOOL_MAP, searchTools } from '../lib/tools'
import type { Tool } from '../lib/tools'
import { getRecent } from '../lib/recent'

function ToolCard({ tool }: { tool: Tool }) {
  return (
    <Link
      to={`/t/${tool.id}`}
      className="group flex flex-col gap-2 rounded-xl border border-line bg-surface p-4 no-underline transition-colors hover:border-brand/60"
    >
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand/12 text-brand">
          <tool.icon size={18} />
        </span>
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-fg">{tool.name}</h3>
        <ArrowRight
          size={15}
          className="shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100"
        />
      </div>
      <p className="text-xs leading-relaxed text-muted">{tool.desc}</p>
    </Link>
  )
}

export default function Home() {
  const [q, setQ] = useState('')
  const hits = useMemo(() => searchTools(q), [q])
  const recent = useMemo(
    () => getRecent().map((id) => TOOL_MAP[id]).filter((t): t is Tool => Boolean(t)),
    [],
  )
  const searching = q.trim().length > 0

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 p-4 md:p-8">
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-black md:text-3xl">开发者工具箱</h1>
          <p className="max-w-2xl text-sm text-muted">
            平时开发要用的小工具都收在这里：配置生成、打点映射、JSON 格式化、Base64、加解密、颜色转换。
            计算都在浏览器本地完成，输入内容不上传，粘敏感数据也放心。唯一的例外是「配置生成器」
            需要查 DNS，只会把域名发给公共 DNS 服务。
          </p>
        </div>
        <div className="relative max-w-md">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="搜索工具，比如 base64、配置、aes…"
            className="h-11 w-full rounded-xl border border-line bg-surface pr-3 pl-9 text-sm outline-none focus:border-brand/70"
          />
        </div>
      </section>

      {!searching && recent.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-muted">最近使用</h2>
          <div className="flex flex-wrap gap-2">
            {recent.map((t) => (
              <Link
                key={t.id}
                to={`/t/${t.id}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-fg no-underline hover:border-brand/60"
              >
                <t.icon size={14} className="text-brand" />
                {t.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      {searching ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold text-muted">
            匹配到 {hits.length} 个工具
          </h2>
          {hits.length ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {hits.map((t) => (
                <ToolCard key={t.id} tool={t} />
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-muted">没找到，换个关键词试试。</p>
          )}
        </section>
      ) : (
        GROUPS.map((g) => {
          const items = TOOLS.filter((t) => t.group === g.id)
          return (
            <section key={g.id} className="flex flex-col gap-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                {g.name}
                <span className="text-xs font-normal text-muted">{items.length}</span>
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((t) => (
                  <ToolCard key={t.id} tool={t} />
                ))}
              </div>
            </section>
          )
        })
      )}
    </div>
  )
}
