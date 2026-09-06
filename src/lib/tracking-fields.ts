/** 「行为打点映射」的字段词表，来源见 field-list.ts。 */
import { fieldsUrl, loadFieldList } from './field-list'
import type { FieldsSource } from './field-list'

export type { FieldsSource }

/** 部署时这个文件的相对位置，用于在界面上告诉用户去哪儿改 */
export const FIELDS_FILE = 'data/tracking-fields.json'
export const FIELDS_URL = fieldsUrl(FIELDS_FILE)

export function loadFields(): Promise<FieldsSource> {
  return loadFieldList(FIELDS_FILE)
}
