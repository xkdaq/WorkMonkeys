import { GROUPS } from './tools'
import type { GroupId } from './tools'

const KEY = 'wm-collapsed-groups'

/** 读取用户折叠起来的分组。存储不可用时按「全部展开」处理。 */
export function loadCollapsed(): Set<GroupId> {
  try {
    const raw = localStorage.getItem(KEY)
    const arr: unknown = raw ? JSON.parse(raw) : []
    if (!Array.isArray(arr)) return new Set()
    // 过滤掉早期版本留下的、现在已不存在的分组 id
    const valid = new Set<string>(GROUPS.map((g) => g.id))
    return new Set(arr.filter((x): x is GroupId => typeof x === 'string' && valid.has(x)))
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
