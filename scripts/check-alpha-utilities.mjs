/**
 * 校验「半透明工具类」在微信 WebView 里不会退化成实心色。
 *
 * 背景：Tailwind v4 把 `bg-brand/5` 编译成 color-mix()，降级值却是完全不透明的原色。
 * 微信内置 WebView 不支持 color-mix()，于是淡色底变实心、半透明遮罩变纯黑。
 * src/index.css 末尾用 rgb(<通道> / <透明度>) 重写了这些类，本脚本负责确认「没漏」：
 * 凡是 Tailwind 用 color-mix() 生成的选择器，都必须在那份兼容清单里出现。
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const assetsDir = join(root, 'dist/assets')

const cssFiles = readdirSync(assetsDir).filter((f) => f.endsWith('.css'))
if (cssFiles.length === 0) {
  console.error('[check-alpha-utilities] dist/assets 下没有 css，请先执行 vite build')
  process.exit(1)
}
const built = cssFiles.map((f) => readFileSync(join(assetsDir, f), 'utf8')).join('\n')

// Tailwind 为每个透明度工具类生成 `@supports (color:color-mix(...)){ <规则>... }`。
// 压缩后一个 @supports 里可能塞了多条规则，所以要按花括号配平取出整块再逐条解析。
const generated = new Set()
const OPEN = /@supports \(color:color-mix\([^)]*\)\)\s*\{/g
for (let m; (m = OPEN.exec(built)); ) {
  let depth = 1
  let i = m.index + m[0].length
  const start = i
  for (; i < built.length && depth > 0; i++) {
    if (built[i] === '{') depth++
    else if (built[i] === '}') depth--
  }
  const body = built.slice(start, i - 1)
  for (const rule of body.matchAll(/([^{}]+)\{[^{}]*\}/g)) {
    for (const sel of rule[1].split(',')) {
      const trimmed = sel.trim()
      if (trimmed) generated.add(trimmed)
    }
  }
}

// 兼容清单：src/index.css 里显式声明过的选择器（@layer utilities 重写 + base 层覆盖）
const source = readFileSync(join(root, 'src/index.css'), 'utf8')
const covered = new Set(
  [...source.matchAll(/^\s*([.:][^{\n]+?)\s*\{$/gm)].map((m) => m[1].replace(/\\/g, '')),
)

const missing = [...generated].filter((sel) => !covered.has(sel.replace(/\\/g, '')))

if (missing.length > 0) {
  console.error(
    '[check-alpha-utilities] 下列工具类用了 color-mix()，但 src/index.css 的兼容清单里没有对应重写，\n' +
      '在微信 WebView 里会退化成实心色。请在 src/index.css 末尾的 @layer utilities 中补上：\n' +
      missing.map((s) => `  ${s}`).join('\n'),
  )
  process.exit(1)
}

console.log(`[check-alpha-utilities] ${generated.size} 个半透明工具类均已覆盖`)
