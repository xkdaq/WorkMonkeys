/**
 * 配置存档服务（server/config-store.mjs）的前端接口。
 * 口令存在本机 localStorage，只随 /api/configs 请求发给自己的服务器。
 */

const API = '/api/configs'
const TOKEN_KEY = 'wm-config-store-token'

export interface StoredMatch {
  /** 第几个版本，0 是最新 */
  version: number
  savedAt: string
  /** 命中的行 */
  lines: string[]
}

export interface StoredSummary {
  id: string
  appName: string
  createdAt: string
  updatedAt: string
  versionCount: number
  /** 最新版本的正文 */
  content: string
  /** 搜索时才有：哪些版本命中、命中了哪几行 */
  matches?: StoredMatch[]
}

export interface StoredVersion {
  content: string
  savedAt: string
}

export interface StoredConfig {
  id: string
  appName: string
  createdAt: string
  updatedAt: string
  /** 新的在前 */
  versions: StoredVersion[]
}

export interface SaveResult {
  id: string
  versionCount: number
  /** 和最新版本内容一样，没有新增版本 */
  unchanged: boolean
}

export class StoreError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function loadToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? ''
  } catch {
    return ''
  }
}

export function saveToken(token: string) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* 隐私模式下只在本次会话里生效 */
  }
}

async function call<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(API + path, {
      ...init,
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    })
  } catch {
    throw new StoreError(0, '连不上存档服务，检查网络或服务器')
  }

  // 没部署存档服务时，nginx 的 SPA 回落会把 /api/configs 当页面返回 index.html
  const isJson = (res.headers.get('content-type') ?? '').includes('application/json')
  if (!isJson) {
    throw new StoreError(res.status, res.ok ? '服务器上还没部署存档服务（/api/ 没转发到 config-store）' : `存档服务不可用（HTTP ${res.status}）`)
  }
  const body = (await res.json()) as T & { error?: string }
  if (!res.ok) throw new StoreError(res.status, body.error ?? `HTTP ${res.status}`)
  return body
}

export async function listConfigs(token: string, q: string): Promise<StoredSummary[]> {
  const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''
  return (await call<{ items: StoredSummary[] }>(token, qs)).items
}

export function getConfig(token: string, id: string): Promise<StoredConfig> {
  return call<StoredConfig>(token, `/${encodeURIComponent(id)}`)
}

export function putConfig(token: string, id: string, content: string, appName?: string): Promise<SaveResult> {
  return call<SaveResult>(token, `/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify({ content, appName }),
  })
}

export function deleteConfig(token: string, id: string): Promise<{ deleted: boolean }> {
  return call(token, `/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

/** 2026-12-10 18:30 */
export function formatTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}
