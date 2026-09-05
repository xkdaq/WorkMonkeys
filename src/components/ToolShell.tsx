import type { ReactNode } from 'react'

/** 每个工具页统一使用的外壳：标题区 + 内容区。 */
export default function ToolShell({
  title,
  desc,
  children,
}: {
  title: ReactNode
  desc?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-4 md:p-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-xl font-bold md:text-2xl">{title}</h1>
        {desc ? <p className="text-sm text-muted">{desc}</p> : null}
      </header>
      {children}
    </div>
  )
}
