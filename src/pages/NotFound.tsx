import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-10 text-center">
      <div className="text-5xl font-black text-brand">404</div>
      <p className="text-sm text-muted">这个工具还没造出来，或者地址敲错了。</p>
      <Link
        to="/"
        className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-brand-fg no-underline hover:opacity-90"
      >
        回工具列表
      </Link>
    </div>
  )
}
