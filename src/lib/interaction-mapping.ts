/**
 * 「前端交互映射」：把固定的交互字段集合随机映射成一组互不重复的中性单词。
 *
 * 字段集合与单词池都放在服务器的静态 JSON 里（见 field-list.ts），页面只读；
 * 抽词走 Web Crypto 的均匀随机，Math.random 在不同引擎里分布不保证均匀，
 * 混淆用的映射表不该带这种可预测性。
 */
import { fieldsUrl, loadFieldList } from './field-list'
import type { FieldsSource } from './field-list'
import { randomInt } from './random'

export type { FieldsSource }

/** 部署时这两个文件的相对位置，用于在界面上告诉用户去哪儿改 */
export const INTERACTION_FIELDS_FILE = 'data/interaction-fields.json'
export const INTERACTION_WORDS_FILE = 'data/interaction-words.json'
export const INTERACTION_FIELDS_URL = fieldsUrl(INTERACTION_FIELDS_FILE)
export const INTERACTION_WORDS_URL = fieldsUrl(INTERACTION_WORDS_FILE)

export function loadInteractionFields(): Promise<FieldsSource> {
  return loadFieldList(INTERACTION_FIELDS_FILE)
}

export function loadInteractionWords(): Promise<FieldsSource> {
  return loadFieldList(INTERACTION_WORDS_FILE)
}

export interface Entry {
  /** 固定集合里的原字段名 */
  field: string
  /** 本次抽到的单词 */
  word: string
}

export interface MappingResult {
  entries: Entry[]
  mapping: Record<string, string>
  /** 反查用：单词 -> 原字段 */
  reverse: Record<string, string>
  /** 生成时刻，写进 full 形态的 JSON 里，方便对上是哪一次的结果 */
  generatedAt: string
  fields: string[]
  words: string[]
}

/**
 * 从 pool 里等概率抽 n 个互不重复的元素（部分 Fisher-Yates，不改动入参）。
 * 单次生成不允许重复，否则两个字段在前端会写到同一个 key 上。
 */
export function sample(pool: string[], n: number): string[] {
  const arr = [...pool]
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    const j = randomInt(i, arr.length - 1)
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
    out.push(arr[i])
  }
  return out
}

export function buildMapping(fields: string[], words: string[]): MappingResult {
  // 单词池里剔掉与原字段同名的词：映射成自己等于没混淆，看结果时也容易误判
  const taken = new Set(fields)
  const pool = words.filter((w) => !taken.has(w))
  if (pool.length < fields.length) {
    throw new Error(`单词池只有 ${pool.length} 个可用单词，少于 ${fields.length} 个字段，无法保证不重复`)
  }

  const picked = sample(pool, fields.length)
  const entries: Entry[] = fields.map((field, i) => ({ field, word: picked[i] }))

  return {
    entries,
    mapping: Object.fromEntries(entries.map((e) => [e.field, e.word])),
    reverse: Object.fromEntries(entries.map((e) => [e.word, e.field])),
    generatedAt: new Date().toISOString(),
    fields,
    words,
  }
}
