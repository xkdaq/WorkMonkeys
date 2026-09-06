/**
 * 字段词表从静态资源加载，而不是编译进 bundle。
 *
 * 这样可以直接改服务器上的 dist/data/tracking-fields.json，刷新页面即生效，
 * 不需要重新构建前端。页面只负责展示，增删字段一律改那个文件。
 */

export const FIELDS_URL = `${import.meta.env.BASE_URL}data/tracking-fields.json`

/** 部署时这个文件的相对位置，用于在界面上告诉用户去哪儿改 */
export const FIELDS_FILE = 'data/tracking-fields.json'

export interface FieldsSource {
  fields: string[]
  updatedAt?: string
}

/**
 * 拉取词表。带 no-cache 是为了让改完文件刷新就能看到新内容，
 * 否则浏览器可能一直用缓存里的旧副本。
 */
export async function loadFields(): Promise<FieldsSource> {
  const res = await fetch(FIELDS_URL, { cache: 'no-cache' })
  if (!res.ok) throw new Error(`读取 ${FIELDS_FILE} 失败：HTTP ${res.status}`)

  const json: unknown = await res.json()

  // 同时接受 { fields: [...] } 和裸数组两种写法，手改文件时不容易出错
  const raw = Array.isArray(json) ? json : (json as { fields?: unknown }).fields
  if (!Array.isArray(raw)) {
    throw new Error(`${FIELDS_FILE} 格式不对：需要字符串数组，或 { "fields": [...] }`)
  }

  const fields = raw.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim())
  if (fields.length === 0) throw new Error(`${FIELDS_FILE} 里没有任何字段`)

  const updatedAt = !Array.isArray(json) ? (json as { updatedAt?: string }).updatedAt : undefined
  return { fields: [...new Set(fields)], updatedAt }
}
