import { lazy } from 'react'
import type { ComponentType } from 'react'
import {
  ArrowLeftRight,
  Binary,
  Braces,
  CalendarClock,
  Clock,
  Code,
  FileCode,
  GitCompare,
  Hash,
  KeyRound,
  Link2,
  Lock,
  Palette,
  QrCode,
  Regex,
  Route,
  ShieldCheck,
  Sparkles,
  Type,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export type GroupId = 'json' | 'encode' | 'crypto' | 'misc'

export interface ToolGroup {
  id: GroupId
  name: string
}

export interface Tool {
  /** 路由片段，如 json-formatter -> /t/json-formatter */
  id: string
  name: string
  group: GroupId
  desc: string
  /** 搜索用关键字（含英文别名） */
  keywords: string[]
  icon: LucideIcon
  component: ComponentType
}

export const GROUPS: ToolGroup[] = [
  { id: 'json', name: 'JSON / 数据结构' },
  { id: 'encode', name: '编解码' },
  { id: 'crypto', name: '哈希与加解密' },
  { id: 'misc', name: '开发杂项' },
]

export const TOOLS: Tool[] = [
  {
    id: 'json-formatter',
    name: 'JSON 格式化 / 校验',
    group: 'json',
    desc: '美化、压缩、排序键名、转义与反转义，出错时定位到具体行列。',
    keywords: ['json', 'format', 'beautify', 'minify', 'validate', '格式化', '压缩', '校验'],
    icon: Braces,
    component: lazy(() => import('../pages/tools/json/JsonFormatter')),
  },
  {
    id: 'json-yaml',
    name: 'JSON ↔ YAML',
    group: 'json',
    desc: 'JSON 与 YAML 双向转换，支持多文档 YAML。',
    keywords: ['json', 'yaml', 'yml', 'convert', '转换'],
    icon: ArrowLeftRight,
    component: lazy(() => import('../pages/tools/json/JsonYaml')),
  },
  {
    id: 'json-to-ts',
    name: 'JSON → TypeScript',
    group: 'json',
    desc: '由 JSON 样本推导 TypeScript interface / type，可选可空字段合并。',
    keywords: ['json', 'typescript', 'ts', 'interface', 'type', '类型', '实体'],
    icon: FileCode,
    component: lazy(() => import('../pages/tools/json/JsonToTs')),
  },
  {
    id: 'jsonpath',
    name: 'JSONPath 查询',
    group: 'json',
    desc: '用 JSONPath 表达式从大 JSON 中筛数据，实时预览命中结果。',
    keywords: ['json', 'jsonpath', 'query', 'filter', '查询', '筛选'],
    icon: Route,
    component: lazy(() => import('../pages/tools/json/JsonPath')),
  },
  {
    id: 'base64',
    name: 'Base64 编解码',
    group: 'encode',
    desc: '文本与文件的 Base64 互转，支持 URL-safe 变体和图片 Data URL 预览。',
    keywords: ['base64', 'encode', 'decode', 'dataurl', '图片', '编码'],
    icon: Binary,
    component: lazy(() => import('../pages/tools/encode/Base64Tool')),
  },
  {
    id: 'url-codec',
    name: 'URL 编解码',
    group: 'encode',
    desc: 'encodeURIComponent / encodeURI 互转，并拆解 URL 的各段与查询参数。',
    keywords: ['url', 'uri', 'encode', 'decode', 'query', '参数', '编码'],
    icon: Link2,
    component: lazy(() => import('../pages/tools/encode/UrlCodec')),
  },
  {
    id: 'html-entity',
    name: 'HTML 实体',
    group: 'encode',
    desc: 'HTML 实体编码与解码，可选只转义必要字符或全部非 ASCII。',
    keywords: ['html', 'entity', 'escape', 'unescape', '转义', '实体'],
    icon: Code,
    component: lazy(() => import('../pages/tools/encode/HtmlEntity')),
  },
  {
    id: 'unicode',
    name: 'Unicode / 转义',
    group: 'encode',
    desc: '中文与 \\uXXXX、\\xXX、&#NNN; 之间互转，附码点明细表。',
    keywords: ['unicode', 'escape', 'utf8', 'codepoint', '中文', '转义'],
    icon: Type,
    component: lazy(() => import('../pages/tools/encode/UnicodeCodec')),
  },
  {
    id: 'jwt',
    name: 'JWT 解析',
    group: 'encode',
    desc: '解析 Header / Payload / Signature，展开常见时间字段并校验是否过期。',
    keywords: ['jwt', 'token', 'jws', 'decode', '令牌', '解析'],
    icon: ShieldCheck,
    component: lazy(() => import('../pages/tools/encode/JwtDecoder')),
  },
  {
    id: 'hex',
    name: '进制 / Hex 转换',
    group: 'encode',
    desc: '文本 ↔ Hex ↔ 字节数组，以及 2/8/10/16 进制数值互转。',
    keywords: ['hex', 'bin', 'oct', 'dec', 'radix', '进制', '十六进制', '字节'],
    icon: Binary,
    component: lazy(() => import('../pages/tools/encode/HexCodec')),
  },
  {
    id: 'hash',
    name: '哈希摘要',
    group: 'crypto',
    desc: 'MD5 / SHA-1 / SHA-256 / SHA-512 等一次算全，支持文本与文件。',
    keywords: ['hash', 'md5', 'sha1', 'sha256', 'sha512', '摘要', '校验和'],
    icon: Hash,
    component: lazy(() => import('../pages/tools/crypto/HashTool')),
  },
  {
    id: 'hmac',
    name: 'HMAC 签名',
    group: 'crypto',
    desc: '用密钥生成 HMAC-MD5/SHA 系列签名，输出 Hex 或 Base64。',
    keywords: ['hmac', 'sign', 'signature', 'key', '签名', '密钥'],
    icon: KeyRound,
    component: lazy(() => import('../pages/tools/crypto/HmacTool')),
  },
  {
    id: 'aes',
    name: 'AES / DES 加解密',
    group: 'crypto',
    desc: 'AES、DES、3DES 对称加解密，可配模式、填充、IV 与密钥编码方式。',
    keywords: ['aes', 'des', '3des', 'cbc', 'ecb', 'iv', '对称', '加密', '解密'],
    icon: Lock,
    component: lazy(() => import('../pages/tools/crypto/AesTool')),
  },
  {
    id: 'rsa',
    name: 'RSA 加解密',
    group: 'crypto',
    desc: '生成密钥对、用公钥加密 / 私钥解密，也可做私钥签名与公钥验签。',
    keywords: ['rsa', 'publickey', 'privatekey', 'pem', '非对称', '公钥', '私钥'],
    icon: KeyRound,
    component: lazy(() => import('../pages/tools/crypto/RsaTool')),
  },
  {
    id: 'timestamp',
    name: '时间戳转换',
    group: 'misc',
    desc: '秒 / 毫秒时间戳与日期互转，含常用时区与相对时间。',
    keywords: ['timestamp', 'unix', 'date', 'time', 'iso', '时间戳', '日期', '时区'],
    icon: Clock,
    component: lazy(() => import('../pages/tools/misc/TimestampTool')),
  },
  {
    id: 'cron',
    name: 'Cron 表达式',
    group: 'misc',
    desc: '解释 Cron 含义并推算接下来的执行时间，支持 5/6 位表达式。',
    keywords: ['cron', 'crontab', 'schedule', 'quartz', '定时', '表达式'],
    icon: CalendarClock,
    component: lazy(() => import('../pages/tools/misc/CronTool')),
  },
  {
    id: 'regex',
    name: '正则测试',
    group: 'misc',
    desc: '实时高亮匹配、查看分组与命名分组，并试跑替换结果。',
    keywords: ['regex', 'regexp', 'match', 'replace', '正则', '匹配', '替换'],
    icon: Regex,
    component: lazy(() => import('../pages/tools/misc/RegexTester')),
  },
  {
    id: 'diff',
    name: '文本对比 Diff',
    group: 'misc',
    desc: '按行 / 词 / 字符对比两段文本，可忽略大小写与空白。',
    keywords: ['diff', 'compare', 'text', 'patch', '对比', '差异'],
    icon: GitCompare,
    component: lazy(() => import('../pages/tools/misc/TextDiff')),
  },
  {
    id: 'qrcode',
    name: '二维码生成 / 识别',
    group: 'misc',
    desc: '文本生成二维码并下载 PNG，也能上传图片反解出内容。',
    keywords: ['qrcode', 'qr', 'scan', 'decode', '二维码', '扫码'],
    icon: QrCode,
    component: lazy(() => import('../pages/tools/misc/QrCodeTool')),
  },
  {
    id: 'uuid',
    name: 'UUID / 随机串',
    group: 'misc',
    desc: '批量生成 UUID v4、NanoID 风格随机串与强随机密码。',
    keywords: ['uuid', 'guid', 'nanoid', 'random', 'password', '随机', '密码'],
    icon: Sparkles,
    component: lazy(() => import('../pages/tools/misc/UuidTool')),
  },
  {
    id: 'color',
    name: '颜色转换',
    group: 'misc',
    desc: 'HEX / RGB / HSL 互转，生成 Android 与 iOS 可直接粘贴的颜色写法。',
    keywords: ['color', 'hex', 'rgb', 'hsl', 'argb', '颜色', '取色'],
    icon: Palette,
    component: lazy(() => import('../pages/tools/misc/ColorTool')),
  },
]

export const TOOL_MAP: Record<string, Tool> = Object.fromEntries(TOOLS.map((t) => [t.id, t]))

export function groupName(id: GroupId) {
  return GROUPS.find((g) => g.id === id)?.name ?? id
}

export function searchTools(q: string): Tool[] {
  const s = q.trim().toLowerCase()
  if (!s) return TOOLS
  return TOOLS.filter((t) =>
    [t.name, t.desc, t.id, ...t.keywords].some((f) => f.toLowerCase().includes(s)),
  )
}
