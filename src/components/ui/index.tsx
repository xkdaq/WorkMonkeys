import { useCallback, useEffect, useState } from 'react'
import type {
  ReactNode,
  Ref,
  TextareaHTMLAttributes,
  InputHTMLAttributes,
  SelectHTMLAttributes,
  ButtonHTMLAttributes,
} from 'react'
import { Check, Copy, Download, Trash, X } from 'lucide-react'

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ')
}

/* ---------------- Button ---------------- */

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'default' | 'ghost' | 'danger'
  size?: 'sm' | 'md'
}

export function Button({ variant = 'default', size = 'md', className, ...rest }: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors select-none disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer'
  const sizes = { sm: 'h-8 px-2.5 text-xs', md: 'h-9 px-3.5 text-sm' }
  const variants = {
    primary: 'bg-brand text-brand-fg hover:opacity-90',
    default: 'bg-surface-2 text-fg border border-line hover:border-brand/60',
    ghost: 'text-muted hover:text-fg hover:bg-surface-2',
    danger: 'bg-surface-2 text-err border border-line hover:border-err/60',
  }
  return <button className={cx(base, sizes[size], variants[variant], className)} {...rest} />
}

/* ---------------- Inputs ---------------- */

export function Input({
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  return (
    <input
      className={cx(
        'h-9 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none',
        'focus:border-brand/70 placeholder:text-muted/70',
        className,
      )}
      {...rest}
    />
  )
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cx(
        'h-9 w-full cursor-pointer rounded-lg border border-line bg-surface px-2.5 text-sm outline-none focus:border-brand/70',
        className,
      )}
      {...rest}
    >
      {children}
    </select>
  )
}

export function TextArea({
  className,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> }) {
  return (
    <textarea
      spellCheck={false}
      className={cx(
        'w-full resize-y rounded-lg border border-line bg-surface p-3 font-mono text-[13px] leading-relaxed outline-none',
        'focus:border-brand/70 placeholder:text-muted/70',
        className,
      )}
      {...rest}
    />
  )
}

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label?: ReactNode
  hint?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <label className={cx('flex flex-col gap-1.5', className)}>
      {label ? <span className="text-xs font-medium text-muted">{label}</span> : null}
      {children}
      {hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </label>
  )
}

/* ---------------- Layout bits ---------------- */

export function Panel({
  title,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cx('flex min-w-0 flex-col rounded-xl border border-line bg-surface', className)}>
      {(title || actions) && (
        <header className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-1.5">
          <h3 className="text-sm font-semibold">{title}</h3>
          <div className="flex flex-wrap items-center gap-1.5">{actions}</div>
        </header>
      )}
      <div className={cx('min-w-0 p-3', bodyClassName)}>{children}</div>
    </section>
  )
}

export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('flex flex-wrap items-end gap-2', className)}>{children}</div>
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  fill = false,
}: {
  value: T
  onChange: (v: T) => void
  options: Array<{ value: T; label: ReactNode }>
  className?: string
  /** 撑满容器宽度、按钮等分，并对齐输入框高度（h-9）。用于放进 Field 一列时避免右侧留白 */
  fill?: boolean
}) {
  return (
    <div
      className={cx(
        'rounded-lg border border-line bg-surface-2 p-0.5',
        fill ? 'flex h-9 w-full' : 'inline-flex',
        className,
      )}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx(
            'cursor-pointer rounded-md text-xs font-medium transition-colors',
            fill ? 'flex flex-1 items-center justify-center px-3' : 'px-3 py-1.5',
            value === o.value ? 'bg-brand text-brand-fg' : 'text-muted hover:text-fg',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Alert({ kind = 'err', children }: { kind?: 'err' | 'ok' | 'warn'; children: ReactNode }) {
  const tone = {
    err: 'border-err/40 bg-err/10 text-err',
    ok: 'border-ok/40 bg-ok/10 text-ok',
    warn: 'border-warn/40 bg-warn/10 text-warn',
  }[kind]
  return (
    <div className={cx('rounded-lg border px-3 py-2 font-mono text-xs break-all whitespace-pre-wrap', tone)}>
      {children}
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="py-10 text-center text-sm text-muted">{children}</div>
}

export function KV({ k, v }: { k: ReactNode; v: ReactNode }) {
  return (
    <div className="flex gap-3 border-b border-line py-1.5 last:border-b-0">
      <div className="w-32 shrink-0 text-xs text-muted">{k}</div>
      <div className="min-w-0 flex-1 font-mono text-xs break-all">{v}</div>
    </div>
  )
}

/* ---------------- Modal ---------------- */

export function Modal({
  open,
  onClose,
  title,
  footer,
  children,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  footer?: ReactNode
  children: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button aria-label="关闭" className="absolute inset-0 h-full w-full cursor-default bg-black/60" onClick={onClose} />
      <div className="relative flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-2xl">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h3 className="text-sm font-semibold">{title}</h3>
          <button onClick={onClose} className="cursor-pointer text-muted hover:text-fg" aria-label="关闭">
            <X size={17} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
        {footer ? (
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3">
            {footer}
          </footer>
        ) : null}
      </div>
    </div>
  )
}

/* ---------------- Actions ---------------- */

export function useCopy() {
  const [copied, setCopied] = useState(false)
  const copy = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1400)
  }, [])
  return { copied, copy }
}

export function CopyButton({ text, label = '复制' }: { text: string; label?: string }) {
  const { copied, copy } = useCopy()
  return (
    <Button size="sm" variant="ghost" disabled={!text} onClick={() => copy(text)} title="复制到剪贴板">
      {copied ? <Check size={14} className="text-ok" /> : <Copy size={14} />}
      {copied ? '已复制' : label}
    </Button>
  )
}

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  // 下载在部分浏览器里是异步开始的，立刻 revoke 会让它拿到空文件
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function downloadText(filename: string, text: string, mime = 'text/plain;charset=utf-8') {
  downloadBlob(filename, new Blob([text], { type: mime }))
}

export function DownloadButton({ filename, text }: { filename: string; text: string }) {
  return (
    <Button size="sm" variant="ghost" disabled={!text} onClick={() => downloadText(filename, text)} title="下载">
      <Download size={14} />
      下载
    </Button>
  )
}

export function ClearButton({ onClick }: { onClick: () => void }) {
  return (
    <Button size="sm" variant="ghost" onClick={onClick} title="清空">
      <Trash size={14} />
      清空
    </Button>
  )
}
