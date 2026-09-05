import { useMemo, useState } from 'react'
import ToolShell from '../../../components/ToolShell'
import { Alert, CopyButton, Field, Input, KV, Panel } from '../../../components/ui'

interface Rgb {
  r: number
  g: number
  b: number
  a: number
}

function clamp(n: number, lo = 0, hi = 255) {
  return Math.min(hi, Math.max(lo, n))
}

function parseColor(input: string): Rgb | null {
  const s = input.trim().toLowerCase()
  if (!s) return null

  // #RGB / #RGBA / #RRGGBB / #RRGGBBAA / #AARRGGBB（Android 写法，用 8 位且以 0x/# 开头时按 AARRGGBB 处理需用户选择，这里按 RRGGBBAA）
  const hex = s.replace(/^(#|0x)/, '')
  if (/^[0-9a-f]{3,8}$/.test(hex)) {
    if (hex.length === 3 || hex.length === 4) {
      const [r, g, b, a] = hex.split('')
      return {
        r: parseInt(r + r, 16),
        g: parseInt(g + g, 16),
        b: parseInt(b + b, 16),
        a: a ? parseInt(a + a, 16) / 255 : 1,
      }
    }
    if (hex.length === 6 || hex.length === 8) {
      return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16),
        a: hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1,
      }
    }
  }

  const rgb = /^rgba?\(([^)]+)\)$/.exec(s)
  if (rgb) {
    const nums = rgb[1].split(/[,/\s]+/).filter(Boolean).map(Number)
    if (nums.length >= 3 && nums.slice(0, 3).every((n) => !Number.isNaN(n))) {
      return { r: clamp(nums[0]), g: clamp(nums[1]), b: clamp(nums[2]), a: nums[3] === undefined ? 1 : clamp(nums[3], 0, 1) }
    }
  }

  const hsl = /^hsla?\(([^)]+)\)$/.exec(s)
  if (hsl) {
    const nums = hsl[1].split(/[,/\s]+/).filter(Boolean).map((x) => Number(x.replace('%', '')))
    if (nums.length >= 3) return hslToRgb(nums[0], nums[1], nums[2], nums[3] === undefined ? 1 : nums[3])
  }

  return null
}

function hslToRgb(h: number, s: number, l: number, a = 1): Rgb {
  const S = s / 100
  const L = l / 100
  const k = (n: number) => (n + h / 30) % 12
  const f = (n: number) => L - S * Math.min(L, 1 - L) * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return { r: Math.round(f(0) * 255), g: Math.round(f(8) * 255), b: Math.round(f(4) * 255), a }
}

function rgbToHsl({ r, g, b }: Rgb) {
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

function luminance({ r, g, b }: Rgb) {
  const f = (v: number) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

function contrast(a: Rgb, b: Rgb) {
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

export default function ColorTool() {
  const [input, setInput] = useState('#5b4ef0')
  const rgb = useMemo(() => parseColor(input), [input])

  const info = useMemo(() => {
    if (!rgb) return null
    const hexStr = `#${hex2(rgb.r)}${hex2(rgb.g)}${hex2(rgb.b)}`
    const alphaHex = hex2(rgb.a * 255)
    const hsl = rgbToHsl(rgb)
    return {
      hex: hexStr,
      hexa: `${hexStr}${alphaHex}`,
      argb: `#${alphaHex}${hex2(rgb.r)}${hex2(rgb.g)}${hex2(rgb.b)}`,
      rgb: `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`,
      rgba: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${Number(rgb.a.toFixed(3))})`,
      hsl: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`,
      android: `Color.parseColor("#${alphaHex.toUpperCase()}${hex2(rgb.r).toUpperCase()}${hex2(rgb.g).toUpperCase()}${hex2(rgb.b).toUpperCase()}")`,
      compose: `Color(0x${alphaHex.toUpperCase()}${hex2(rgb.r).toUpperCase()}${hex2(rgb.g).toUpperCase()}${hex2(rgb.b).toUpperCase()})`,
      swift: `UIColor(red: ${(rgb.r / 255).toFixed(3)}, green: ${(rgb.g / 255).toFixed(3)}, blue: ${(rgb.b / 255).toFixed(3)}, alpha: ${Number(rgb.a.toFixed(3))})`,
      onWhite: contrast(rgb, { r: 255, g: 255, b: 255, a: 1 }),
      onBlack: contrast(rgb, { r: 0, g: 0, b: 0, a: 1 }),
    }
  }, [rgb])

  const ramp = useMemo(() => {
    if (!rgb) return []
    const steps = [-0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8]
    return steps.map((s) => {
      const c = shade(rgb, s)
      return { label: s === 0 ? '基色' : s < 0 ? `深 ${Math.round(-s * 100)}%` : `浅 ${Math.round(s * 100)}%`, hex: `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}` }
    })
  }, [rgb])

  return (
    <ToolShell title="颜色转换" desc="HEX / RGB / HSL 互转，顺便给出 Android、Compose、iOS 的写法和对比度。">
      <Panel title="输入颜色">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="任意格式" className="min-w-64 flex-1">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="#5b4ef0 / rgb(91,78,240) / hsl(245,86%,62%)"
              className="font-mono"
            />
          </Field>
          <input
            type="color"
            value={info?.hex ?? '#000000'}
            onChange={(e) => setInput(e.target.value)}
            className="h-10 w-16 cursor-pointer rounded-lg border border-line bg-surface"
          />
          <div
            className="h-10 w-28 rounded-lg border border-line"
            style={{ background: info ? info.rgba : 'transparent' }}
          />
        </div>
      </Panel>

      {!rgb && input.trim() ? <Alert>识别不了这个颜色，试试 #RRGGBB、rgb()、rgba() 或 hsl() 写法</Alert> : null}

      {info && (
        <>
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
                  title="点击设为当前颜色"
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
