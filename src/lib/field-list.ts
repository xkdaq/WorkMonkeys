/**
 * 字段词表统一从静态资源加载，而不是编译进 bundle。
 *
 * 这样可以直接改服务器上的 dist/data/*.json，刷新页面即生效，
 * 不需要重新构建前端。页面只负责展示，增删字段一律改那些文件。
 */

export interface FieldsSource {
  fields: string[]
  updatedAt?: string
}

/** file 是相对站点根的路径，如 data/tracking-fields.json */
export function fieldsUrl(file: string) {
  return `${import.meta.env.BASE_URL}${file}`
}

/**
 * 拉取词表。带 no-cache 是为了让改完文件刷新就能看到新内容，
 * 否则浏览器可能一直用缓存里的旧副本。
 */
export async function loadFieldList(file: string): Promise<FieldsSource> {
  const res = await fetch(fieldsUrl(file), { cache: 'no-cache' })
  if (!res.ok) throw new Error(`读取 ${file} 失败：HTTP ${res.status}`)

  const json: unknown = await res.json()

  // 同时接受 { fields: [...] }、{ words: [...] } 和裸数组三种写法，手改文件时不容易出错
  const obj = Array.isArray(json) ? null : (json as { fields?: unknown; words?: unknown; updatedAt?: string })
  const raw = obj ? (obj.fields ?? obj.words) : json
  if (!Array.isArray(raw)) {
    throw new Error(`${file} 格式不对：需要字符串数组，或 { "fields": [...] }`)
  }

  const fields = raw.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim())
  if (fields.length === 0) throw new Error(`${file} 里没有任何字段`)

  const updatedAt = obj?.updatedAt
  return { fields: [...new Set(fields)], updatedAt }
}
