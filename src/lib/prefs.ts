import type { GroupId } from './tools'

const KEY = 'wm-collapsed-groups'

/** 读取用户折叠起来的分组。存储不可用时按「全部展开」处理。 */
export function loadCollapsed(): Set<GroupId> {
  try {
    const raw = localStorage.getItem(KEY)
    const arr: unknown = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(arr) ? (arr.filter((x) => typeof x === 'string') as GroupId[]) : [])
  } catch {
    return new Set()
  }
}

export function saveCollapsed(set: Set<GroupId>) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...set]))
  } catch {
    /* 隐私模式下忽略 */
  }
}
