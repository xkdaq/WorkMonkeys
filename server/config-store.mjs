#!/usr/bin/env node
/**
 * 配置生成器的服务器存档服务。零依赖，只用 Node 内置模块，nginx 把 /api/ 转发过来。
 *
 * - 每个包名一个 JSON 文件；保存时追加一个版本（最多保留 MAX_VERSIONS 个），旧配置不会被覆盖丢掉
 * - 搜索覆盖包名、应用名和全部版本的正文，空格分隔的多个词要同时命中
 * - 配置里有 package_key / sign_key / aes_key，所以所有 /api/configs 接口都要口令
 *
 * 环境变量：
 *   CONFIG_STORE_TOKEN  必填，访问口令，至少 8 位（页面上输入的就是它）
 *   CONFIG_STORE_DIR    存档目录，默认 ./config-store-data
 *   CONFIG_STORE_PORT   端口，默认 8787
 *   CONFIG_STORE_HOST   监听地址，默认 127.0.0.1：只给本机 nginx 转发，不直接暴露到公网
 *
 * 接口（除 health 外都要 Authorization: Bearer <口令>）：
 *   GET    /api/health              存活检查
 *   GET    /api/configs?q=关键词     列表 / 搜索，按更新时间倒序
 *   GET    /api/configs/:包名        某个包的全部版本
 *   PUT    /api/configs/:包名        保存一个新版本，body: { content, appName? }
 *   DELETE /api/configs/:包名        删除这个包的全部版本
 */

import http from 'node:http'
import { createHash, timingSafeEqual } from 'node:crypto'
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

const TOKEN = process.env.CONFIG_STORE_TOKEN ?? ''
if (TOKEN.length < 8) {
  console.error('[config-store] 先设置环境变量 CONFIG_STORE_TOKEN（访问口令，至少 8 位）')
  process.exit(1)
}
const DIR = path.resolve(process.env.CONFIG_STORE_DIR ?? 'config-store-data')
const PORT = Number(process.env.CONFIG_STORE_PORT ?? 8787)
const HOST = process.env.CONFIG_STORE_HOST ?? '127.0.0.1'

const MAX_BODY = 256 * 1024
const MAX_CONTENT = 128 * 1024
const MAX_VERSIONS = 50
/** 包名格式，同时保证拼文件路径时不会出现 ../ 之类的东西 */
const ID_RE = /^[A-Za-z][\w]*(?:\.[A-Za-z_][\w]*)+$/

/* ---------------- 口令 ---------------- */

const sha = (s) => createHash('sha256').update(s).digest()
const TOKEN_HASH = sha(TOKEN)

/** 比较哈希而不是原文：长度固定，timingSafeEqual 不会因长度不同直接抛错，也不泄露长度 */
function authorized(req) {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization ?? '')
  return m ? timingSafeEqual(sha(m[1].trim()), TOKEN_HASH) : false
}

// 同一 IP 10 分钟内口令错 20 次就先拒绝，挡住穷举
const FAIL_WINDOW = 10 * 60 * 1000
const FAIL_LIMIT = 20
const failures = new Map()

/** 只监听本机、前面一定有 nginx，所以可以信 X-Real-IP */
const clientIp = (req) => String(req.headers['x-real-ip'] ?? req.socket.remoteAddress ?? '')

function isBlocked(ip) {
  const f = failures.get(ip)
  if (!f) return false
  if (Date.now() - f.since > FAIL_WINDOW) {
    failures.delete(ip)
    return false
  }
  return f.count >= FAIL_LIMIT
}

function recordFailure(ip) {
  const f = failures.get(ip)
  if (!f || Date.now() - f.since > FAIL_WINDOW) failures.set(ip, { count: 1, since: Date.now() })
  else f.count++
}

/* ---------------- 存储 ---------------- */

const fileOf = (id) => path.join(DIR, `${id}.json`)

async function load(id) {
  try {
    return JSON.parse(await readFile(fileOf(id), 'utf8'))
  } catch (e) {
    if (e.code === 'ENOENT') return null
    throw e
  }
}

/** 先写临时文件再改名，写到一半断电也不会留下半个 JSON */
async function persist(rec) {
  const file = fileOf(rec.id)
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
  await writeFile(tmp, JSON.stringify(rec, null, 2), { mode: 0o600 })
  await rename(tmp, file)
}

async function loadAll() {
  const names = (await readdir(DIR)).filter((n) => n.endsWith('.json') && ID_RE.test(n.slice(0, -5)))
  const recs = await Promise.all(names.map((n) => load(n.slice(0, -5)).catch(() => null)))
  return recs.filter((r) => r && Array.isArray(r.versions) && r.versions.length)
}

// 同一个包名的写操作排队执行，两个人同时保存也不会互相吞掉版本
const locks = new Map()
function withLock(id, fn) {
  const run = (locks.get(id) ?? Promise.resolve()).then(fn, fn)
  locks.set(id, run.catch(() => {}))
  return run
}

/* ---------------- 搜索 ---------------- */

const termsOf = (q) => q.toLowerCase().split(/\s+/).filter(Boolean)
const hitAll = (text, terms) => {
  const t = text.toLowerCase()
  return terms.every((x) => t.includes(x))
}

/** 命中的行，给页面展示「为什么搜到了它」 */
function matchedLines(content, terms) {
  return content
    .split('\n')
    .filter((l) => terms.some((x) => l.toLowerCase().includes(x)))
    .map((l) => l.trim())
    .slice(0, 4)
}

function summarize(rec, terms) {
  let matches
  if (terms.length) {
    matches = rec.versions
      .map((v, i) => ({ v, i }))
      .filter(({ v }) => hitAll(`${rec.id}\n${rec.appName ?? ''}\n${v.content}`, terms))
      .slice(0, 5)
      .map(({ v, i }) => ({ version: i, savedAt: v.savedAt, lines: matchedLines(v.content, terms) }))
    if (!matches.length) return null
  }
  return {
    id: rec.id,
    appName: rec.appName ?? '',
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
    versionCount: rec.versions.length,
    content: rec.versions[0].content,
    matches,
  }
}

/* ---------------- HTTP ---------------- */

function send(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  })
  res.end(JSON.stringify(body))
}

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (c) => {
      size += c.length
      if (size > MAX_BODY) {
        reject(new HttpError(413, '内容太大'))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

async function route(req, res) {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const pathname = url.pathname.replace(/\/+$/, '')

  if (pathname === '/api/health') return send(res, 200, { ok: true })
  if (pathname !== '/api/configs' && !pathname.startsWith('/api/configs/')) {
    return send(res, 404, { error: '没有这个接口' })
  }

  const ip = clientIp(req)
  if (isBlocked(ip)) return send(res, 429, { error: '口令错误次数太多，10 分钟后再试' })
  if (!authorized(req)) {
    recordFailure(ip)
    return send(res, 401, { error: '口令不对' })
  }

  if (pathname === '/api/configs') {
    if (req.method !== 'GET') return send(res, 405, { error: '不支持的请求方式' })
    const terms = termsOf(url.searchParams.get('q') ?? '')
    const items = (await loadAll())
      .map((r) => summarize(r, terms))
      .filter(Boolean)
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
    return send(res, 200, { items })
  }

  let id
  try {
    id = decodeURIComponent(pathname.slice('/api/configs/'.length))
  } catch {
    return send(res, 400, { error: '包名格式不对' })
  }
  if (!ID_RE.test(id)) return send(res, 400, { error: '包名格式不对' })

  if (req.method === 'GET') {
    const rec = await load(id)
    return rec ? send(res, 200, rec) : send(res, 404, { error: '没有这个包名的存档' })
  }

  if (req.method === 'PUT') {
    let body
    try {
      body = JSON.parse(await readBody(req))
    } catch (e) {
      if (e instanceof HttpError) throw e
      return send(res, 400, { error: '请求内容不是 JSON' })
    }
    const content = typeof body?.content === 'string' ? body.content.replace(/\r\n?/g, '\n').trim() : ''
    const appName = typeof body?.appName === 'string' ? body.appName.trim().slice(0, 100) : ''
    if (!content) return send(res, 400, { error: '配置内容是空的' })
    if (content.length > MAX_CONTENT) return send(res, 413, { error: '配置内容太长' })

    const result = await withLock(id, async () => {
      const now = new Date().toISOString()
      const rec = (await load(id)) ?? { id, appName: '', createdAt: now, updatedAt: now, versions: [] }
      // 和最新一版一模一样就不新增版本，免得连点保存刷出一堆重复记录
      const unchanged = rec.versions[0]?.content === content
      if (!unchanged) {
        rec.versions.unshift({ content, savedAt: now })
        rec.versions = rec.versions.slice(0, MAX_VERSIONS)
        rec.updatedAt = now
      }
      if (appName) rec.appName = appName
      await persist(rec)
      return { id, versionCount: rec.versions.length, unchanged, updatedAt: rec.updatedAt }
    })
    return send(res, 200, result)
  }

  if (req.method === 'DELETE') {
    await withLock(id, () => rm(fileOf(id), { force: true }))
    return send(res, 200, { id, deleted: true })
  }

  return send(res, 405, { error: '不支持的请求方式' })
}

await mkdir(DIR, { recursive: true, mode: 0o700 })

http
  .createServer((req, res) => {
    route(req, res).catch((e) => {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message })
      console.error('[config-store]', e)
      if (!res.headersSent) send(res, 500, { error: '存档服务出错了' })
    })
  })
  .listen(PORT, HOST, () => {
    console.log(`[config-store] http://${HOST}:${PORT}  存档目录 ${DIR}`)
  })
