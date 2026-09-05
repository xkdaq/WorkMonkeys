import { useMemo, useState } from 'react'
import ToolShell from '../../../components/ToolShell'
import { Alert, CopyButton, Field, Input, KV, Panel, Segmented, cx } from '../../../components/ui'

interface Rgb {
  r: number
  g: number
  b: number
  a: number
}

/** 解析结果里 a 为 null，表示输入本身没带透明度信息（如 #RRGGBB、rgb()） */
interface ParsedColor {
  r: number
  g: number
  b: number
  a: number | null
}

function clamp(n: number, lo = 0, hi = 255) {
  return Math.min(hi, Math.max(lo, n))
}

/** 8 位 hex 的字节序：Android 惯用 #AARRGGBB，CSS 标准是 #RRGGBBAA，同一串字符含义不同 */
export type Hex8Order = 'argb' | 'rgba'

/** 判断输入是否是带透明度的 hex，只有这时字节序才有歧义 */
function isAlphaHex(input: string): boolean {
  const hex = input.trim().toLowerCase().replace(/^(#|0x)/, '')
  return /^[0-9a-f]{4}$/.test(hex) || /^[0-9a-f]{8}$/.test(hex)
}

function parseColor(input: string, hex8: Hex8Order = 'argb'): ParsedColor | null {
  const s = input.trim().toLowerCase()
  if (!s) return null

  // #RGB / #RGBA / #RRGGBB / #RRGGBBAA / #AARRGGBB（Android 写法，用 8 位且以 0x/# 开头时按 AARRGGBB 处理需用户选择，这里按 RRGGBBAA）
  const hex = s.replace(/^(#|0x)/, '')
  if (/^[0-9a-f]{3,8}$/.test(hex)) {
    if (hex.length === 3 || hex.length === 4) {
      const ch = hex.split('')
      const [r, g, b, a] =
        hex.length === 4 && hex8 === 'argb' ? [ch[1], ch[2], ch[3], ch[0]] : [ch[0], ch[1], ch[2], ch[3]]
      return {
        r: parseInt(r + r, 16),
        g: parseInt(g + g, 16),
        b: parseInt(b + b, 16),
        a: a ? parseInt(a + a, 16) / 255 : null,
      }
    }
    if (hex.length === 6 || hex.length === 8) {
      const byte = (i: number) => parseInt(hex.slice(i * 2, i * 2 + 2), 16)
      if (hex.length === 8) {
        return hex8 === 'argb'
          ? { r: byte(1), g: byte(2), b: byte(3), a: byte(0) / 255 }
          : { r: byte(0), g: byte(1), b: byte(2), a: byte(3) / 255 }
      }
      return { r: byte(0), g: byte(1), b: byte(2), a: null }
    }
  }

  const rgb = /^rgba?\(([^)]+)\)$/.exec(s)
  if (rgb) {
    const nums = rgb[1].split(/[,/\s]+/).filter(Boolean).map(Number)
    if (nums.length >= 3 && nums.slice(0, 3).every((n) => !Number.isNaN(n))) {
      return { r: clamp(nums[0]), g: clamp(nums[1]), b: clamp(nums[2]), a: nums[3] === undefined ? null : clamp(nums[3], 0, 1) }
    }
  }

  const hsl = /^hsla?\(([^)]+)\)$/.exec(s)
  if (hsl) {
    const nums = hsl[1].split(/[,/\s]+/).filter(Boolean).map((x) => Number(x.replace('%', '')))
    if (nums.length >= 3) return hslToRgb(nums[0], nums[1], nums[2], nums[3] ?? null)
  }

  return null
}

function hslToRgb(h: number, s: number, l: number, a: number | null = null): ParsedColor {
  const S = s / 100
  const L = l / 100
  const k = (n: number) => (n + h / 30) % 12
  const f = (n: number) => L - S * Math.min(L, 1 - L) * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return { r: Math.round(f(0) * 255), g: Math.round(f(8) * 255), b: Math.round(f(4) * 255), a }
}

function rgbToHsl({ r, g, b }: { r: number; g: number; b: number }) {
  const R = r / 255
  const G = g / 255
  const B = b / 255
  const max = Math.max(R, G, B)
  const min = Math.min(R, G, B)
  const l = (max + min) / 2
  const d = max - min
  let h = 0
  let s = 0
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1))
    h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) }
}

const hex2 = (n: number) => clamp(Math.round(n)).toString(16).padStart(2, '0')

function luminance({ r, g, b }: { r: number; g: number; b: number }) {
  const f = (v: number) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

function contrast(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }) {
  const l1 = luminance(a)
  const l2 = luminance(b)
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1]
  return (hi + 0.05) / (lo + 0.05)
}

function shade(c: Rgb, ratio: number): Rgb {
  const t = ratio < 0 ? 0 : 255
  const p = Math.abs(ratio)
  return { r: Math.round((t - c.r) * p + c.r), g: Math.round((t - c.g) * p + c.g), b: Math.round((t - c.b) * p + c.b), a: c.a }
}

/** 透明格子底，铺在色块下面，不然半透明的浅色看着跟不透明一样 */
const CHECKER: React.CSSProperties = {
  backgroundImage:
    'linear-gradient(45deg, rgba(128,128,128,.3) 25%, transparent 25%, transparent 75%, rgba(128,128,128,.3) 75%), ' +
    'linear-gradient(45deg, rgba(128,128,128,.3) 25%, transparent 25%, transparent 75%, rgba(128,128,128,.3) 75%)',
  backgroundSize: '12px 12px',
  backgroundPosition: '0 0, 6px 6px',
}

const ALPHA_TICKS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]

export default function ColorTool() {
  const [input, setInput] = useState('#5b4ef0')
  const [alpha, setAlpha] = useState(1)
  const [hex8Order, setHex8Order] = useState<Hex8Order>('argb')

  const base = useMemo(() => parseColor(input, hex8Order), [input, hex8Order])
  const ambiguous = isAlphaHex(input)

  /** 文本框专用：输入里显式带了透明度才同步滑块，只写 #RRGGBB 时保持当前透明度 */
  const updateInput = (v: string) => {
    setInput(v)
    const c = parseColor(v, hex8Order)
    if (c && c.a !== null) setAlpha(c.a)
  }

  const changeOrder = (v: Hex8Order) => {
    setHex8Order(v)
    const c = parseColor(input, v)
    if (c && c.a !== null) setAlpha(c.a)
  }

  const alphaPct = Math.round(alpha * 100)
  const alphaHex = hex2(alpha * 255)

  const info = useMemo(() => {
    if (!base) return null
    const rgb = { r: base.r, g: base.g, b: base.b }
    const hexStr = `#${hex2(rgb.r)}${hex2(rgb.g)}${hex2(rgb.b)}`
    const AH = alphaHex.toUpperCase()
    const RGB6 = `${hex2(rgb.r)}${hex2(rgb.g)}${hex2(rgb.b)}`.toUpperCase()
    const hsl = rgbToHsl(rgb)
    return {
      ...rgb,
      hex: hexStr,
      hexa: `${hexStr}${alphaHex}`,
      argb: `#${AH}${RGB6}`,
      rgb: `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`,
      rgba: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${Number(alpha.toFixed(3))})`,
      hsl: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`,
      android: `Color.parseColor("#${AH}${RGB6}")`,
      compose: `Color(0x${AH}${RGB6})`,
      swift: `UIColor(red: ${(rgb.r / 255).toFixed(3)}, green: ${(rgb.g / 255).toFixed(3)}, blue: ${(rgb.b / 255).toFixed(3)}, alpha: ${Number(alpha.toFixed(3))})`,
      onWhite: contrast(rgb, { r: 255, g: 255, b: 255 }),
      onBlack: contrast(rgb, { r: 0, g: 0, b: 0 }),
    }
  }, [base, alpha, alphaHex])

  const ramp = useMemo(() => {
    if (!base) return []
    const steps = [-0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8]
    return steps.map((s) => {
      const c = shade({ r: base.r, g: base.g, b: base.b, a: 1 }, s)
      return {
        label: s === 0 ? '基色' : s < 0 ? `深 ${Math.round(-s * 100)}%` : `浅 ${Math.round(s * 100)}%`,
        hex: `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`,
      }
    })
  }, [base])

  return (
    <ToolShell title="颜色转换" desc="HEX / RGB / HSL 互转，带透明度调节，顺便给出 Android、Compose、iOS 的写法和对比度。">
      <Panel title="输入颜色">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="任意格式" className="min-w-64 flex-1">
            <Input
              value={input}
              onChange={(e) => updateInput(e.target.value)}
              placeholder="#5b4ef0 / rgb(91,78,240) / #80FFFFFF / rgba(0,0,0,.5)"
              className="font-mono"
            />
          </Field>
          <input
            type="color"
            value={info?.hex ?? '#000000'}
            onChange={(e) => setInput(e.target.value)}
            className="h-10 w-16 cursor-pointer rounded-lg border border-line bg-surface"
            title="只改颜色，不影响透明度"
          />
          <div className="h-10 w-28 overflow-hidden rounded-lg border border-line" style={CHECKER}>
            <div className="h-full w-full" style={{ background: info ? info.rgba : 'transparent' }} />
          </div>
        </div>

        {ambiguous && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <span className="text-xs text-muted">带透明度的 hex 按哪种字节序读：</span>
            <Segmented
              value={hex8Order}
              onChange={changeOrder}
              options={[
                { value: 'argb', label: '#AARRGGBB（Android）' },
                { value: 'rgba', label: '#RRGGBBAA（CSS）' },
              ]}
            />
          </div>
        )}
      </Panel>

      {!base && input.trim() ? <Alert>识别不了这个颜色，试试 #RRGGBB、#AARRGGBB、rgb()、rgba() 或 hsl() 写法</Alert> : null}

      {info && (
        <>
          <Panel
            title={
              <span className="flex items-baseline gap-2">
                透明度
                <span className="font-mono text-base font-bold text-brand">{alphaPct}%</span>
                <span className="text-xs font-normal text-muted">Alpha 0x{alphaHex.toUpperCase()}</span>
              </span>
            }
          >
            <div className="flex flex-col gap-2">
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={alphaPct}
                onChange={(e) => setAlpha(Number(e.target.value) / 100)}
                className="w-full accent-[var(--brand)]"
                aria-label="透明度百分比"
              />
              <div className="flex justify-between">
                {ALPHA_TICKS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setAlpha(t / 100)}
                    className={cx(
                      'cursor-pointer rounded px-1 py-0.5 text-[10px] tabular-nums transition-colors hover:text-fg',
                      alphaPct === t ? 'font-semibold text-brand' : 'text-muted',
                    )}
                    title={`${t}% · 0x${hex2((t / 100) * 255).toUpperCase()}`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="rounded-md border border-line bg-surface-2 px-2 py-1.5 font-mono text-xs text-muted">
                  #AARRGGBB
                </span>
                <code className="flex-1 rounded-md border border-line px-3 py-1.5 font-mono text-sm break-all">
                  {info.argb}
                </code>
                <CopyButton text={info.argb} />
              </div>
            </div>
          </Panel>

          <div className="grid gap-3 lg:grid-cols-2">
            <Panel title="通用格式">
              <KV k="HEX" v={<Row text={info.hex} />} />
              <KV k="HEX + Alpha" v={<Row text={info.hexa} />} />
              <KV k="RGB" v={<Row text={info.rgb} />} />
              <KV k="RGBA" v={<Row text={info.rgba} />} />
              <KV k="HSL" v={<Row text={info.hsl} />} />
            </Panel>
            <Panel title="平台写法">
              <KV k="Android #AARRGGBB" v={<Row text={info.argb} />} />
              <KV k="Android Java/Kotlin" v={<Row text={info.android} />} />
              <KV k="Jetpack Compose" v={<Row text={info.compose} />} />
              <KV k="iOS UIColor" v={<Row text={info.swift} />} />
            </Panel>
          </div>

          <Panel title="明暗梯度" bodyClassName="p-0">
            <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9">
              {ramp.map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => setInput(c.hex)}
                  className="flex cursor-pointer flex-col items-center gap-1 p-2 hover:bg-surface-2"
                  title="点击设为当前颜色（保留透明度）"
                >
                  <span className="h-12 w-full rounded-md border border-line" style={{ background: c.hex }} />
                  <span className="text-[10px] text-muted">{c.label}</span>
                  <code className="font-mono text-[10px]">{c.hex}</code>
                </button>
              ))}
            </div>
          </Panel>

          <Panel title="对比度（WCAG）">
            <div className="grid gap-3 sm:grid-cols-2">
              <ContrastCard label="白底黑字场景" ratio={info.onWhite} fg={info.hex} bg="#ffffff" />
              <ContrastCard label="黑底场景" ratio={info.onBlack} fg={info.hex} bg="#000000" />
            </div>
          </Panel>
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

function ContrastCard({ label, ratio, fg, bg }: { label: string; ratio: number; fg: string; bg: string }) {
  const grade = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'AA Large' : '不达标'
  const tone = ratio >= 4.5 ? 'text-ok' : ratio >= 3 ? 'text-warn' : 'text-err'
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="mb-2 flex items-center justify-between text-xs text-muted">
        <span>{label}</span>
        <span className={tone}>
          {ratio.toFixed(2)} : 1 · {grade}
        </span>
      </div>
      <div className="grid h-14 place-items-center rounded-md" style={{ background: bg, color: fg }}>
        <span className="text-sm font-semibold">正文示例 Sample 123</span>
      </div>
    </div>
  )
}
