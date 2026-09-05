import { Suspense, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { TOOL_MAP } from '../lib/tools'
import { pushRecent } from '../lib/recent'
import ToolShell from '../components/ToolShell'
import NotFound from './NotFound'

export default function ToolPage() {
  const { id = '' } = useParams()
  const tool = TOOL_MAP[id]

  useEffect(() => {
    if (tool) {
      pushRecent(tool.id)
      document.title = `${tool.name} · WorkMonkeys`
    }
    return () => {
      document.title = 'WorkMonkeys · 开发者工具箱'
    }
  }, [tool])

  if (!tool) return <NotFound />

  const Comp = tool.component
  return (
    <Suspense
      fallback={
        <ToolShell title={tool.name} desc={tool.desc}>
          <div className="py-16 text-center text-sm text-muted">加载中…</div>
        </ToolShell>
      }
    >
      <Comp />
    </Suspense>
  )
}
