/**
 * 为每个工具在 dist 下生成 t/<id>/index.html。
 *
 * 目的：让 https://站点/t/xxx 这类深链接在「服务器没配 SPA fallback」时也能直接打开 ——
 * 磁盘上真的存在对应文件，nginx 按原路径就能命中，不会走到 404。
 * 如果服务器已经配了 try_files ... /index.html，这些文件是无害的冗余。
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const distDir = join(root, 'dist')
const indexPath = join(distDir, 'index.html')

if (!existsSync(indexPath)) {
  console.error('[gen-static-routes] 找不到 dist/index.html，请先执行 vite build')
  process.exit(1)
}

const source = readFileSync(join(root, 'src/lib/tools.ts'), 'utf8')

// TOOLS 数组里每个工具的 id 独占一行、缩进 4 空格；GROUPS 里的 id 写在单行对象内，不会误匹配
const ids = [...source.matchAll(/^ {4}id: '([^']+)',$/gm)].map((m) => m[1])
const expected = (source.match(/component: lazy\(/g) ?? []).length

if (ids.length !== expected || ids.length === 0) {
  console.error(
    `[gen-static-routes] 解析到 ${ids.length} 个工具 id，但注册了 ${expected} 个组件。` +
      'tools.ts 的写法可能变了，请同步更新本脚本，否则会漏生成静态路由。',
  )
  process.exit(1)
}

const html = readFileSync(indexPath, 'utf8')
for (const id of ids) {
  const dir = join(distDir, 't', id)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'index.html'), html)
}

console.log(`[gen-static-routes] 已生成 ${ids.length} 个工具页的静态入口：dist/t/<id>/index.html`)
