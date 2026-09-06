/** 「PushKey 映射」的字段词表，来源见 field-list.ts。 */
import { fieldsUrl, loadFieldList } from './field-list'
import type { FieldsSource } from './field-list'

export type { FieldsSource }

/** 部署时这个文件的相对位置，用于在界面上告诉用户去哪儿改 */
export const PUSH_FIELDS_FILE = 'data/push-key-fields.json'
export const PUSH_FIELDS_URL = fieldsUrl(PUSH_FIELDS_FILE)

export function loadPushKeyFields(): Promise<FieldsSource> {
  return loadFieldList(PUSH_FIELDS_FILE)
}
