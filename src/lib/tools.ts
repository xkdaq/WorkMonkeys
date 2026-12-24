import { lazy } from 'react'
import type { ComponentType } from 'react'
import { BellRing, Binary, Braces, FileCog, Hash, ImageDown, Images, KeyRound, Lock, Palette, Shuffle, Waypoints } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export type GroupId = 'work' | 'common'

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
  { id: 'work', name: '工作开发区' },
  { id: 'common', name: '常用工具' },
]

export const TOOLS: Tool[] = [
  {
    id: 'config-generator',
    name: '配置生成器',
    group: 'work',
    desc: '从配置文本解析出打包用的 key=value，格式不规范也能认，缺的后台 / 中转密钥可自动生成，入口域名自动解析成 IP。',
    keywords: ['config', 'generator', 'parse', 'dns', 'aes', 'key', '配置', '生成', '打包', '域名', '解析', '密钥'],
    icon: FileCog,
    component: lazy(() => import('../pages/tools/work/ConfigGenerator')),
  },
  {
    id: 'tracking-mapping',
    name: '行为打点映射',
    group: 'work',
    desc: '按 md5(package_keys + 字段名) 取末尾 N 位加前缀，批量生成打点字段混淆映射表。',
    keywords: ['tracking', 'mapping', 'md5', 'buried point', '打点', '埋点', '映射', '混淆', '字段'],
    icon: Waypoints,
    component: lazy(() => import('../pages/tools/work/TrackingMapping')),
  },
  {
    id: 'push-key-mapping',
    name: 'PushKey 映射',
    group: 'work',
    desc: 'md5(packageKey + 字段名) 取末尾 N 位、前缀包首字符，配 6 位随机前缀生成推送字段映射表。',
    keywords: ['push', 'pushkey', 'push key', 'mapping', 'md5', 'firebase', '推送', '映射', '混淆', '字段'],
    icon: BellRing,
    component: lazy(() => import('../pages/tools/work/PushKeyMapping')),
  },
  {
    id: 'interaction-mapping',
    name: '前端交互映射',
    group: 'work',
    desc: '把固定的前端交互字段集合随机映射成互不重复的中性英文单词，输出 JSON 与对应表。',
    keywords: ['interaction', 'mapping', 'word', 'obfuscate', 'js bridge', '前端', '交互', '映射', '混淆', '单词', '字段'],
    icon: Shuffle,
    component: lazy(() => import('../pages/tools/work/InteractionMapping')),
  },
  {
    id: 'json-formatter',
    name: 'JSON 格式化 / 校验',
    group: 'common',
    desc: '美化、压缩、排序键名、转义与反转义，出错时定位到具体行列。',
    keywords: ['json', 'format', 'beautify', 'minify', 'validate', '格式化', '压缩', '校验'],
    icon: Braces,
    component: lazy(() => import('../pages/tools/json/JsonFormatter')),
  },
  {
    id: 'base64',
    name: 'Base64 编解码',
    group: 'common',
    desc: '文本与文件的 Base64 互转，支持 URL-safe 变体和图片 Data URL 预览。',
    keywords: ['base64', 'encode', 'decode', 'dataurl', '图片', '编码'],
    icon: Binary,
    component: lazy(() => import('../pages/tools/encode/Base64Tool')),
  },
  {
    id: 'aes',
    name: 'AES / DES 加解密',
    group: 'common',
    desc: 'AES、DES、3DES 对称加解密，可配模式、填充、IV 与密钥编码方式。',
    keywords: ['aes', 'des', '3des', 'cbc', 'ecb', 'iv', '对称', '加密', '解密'],
    icon: Lock,
    component: lazy(() => import('../pages/tools/crypto/AesTool')),
  },
  {
    id: 'app-icon',
    name: 'App 图标生成',
    group: 'common',
    desc: '传一张 1024×1024 的图，一次导出 iOS / Android / macOS / watchOS / Web 全套尺寸并打包 zip。',
    keywords: ['icon', 'appicon', 'logo', 'resize', 'favicon', 'mipmap', '图标', '切图', '尺寸', '生成'],
    icon: Images,
    component: lazy(() => import('../pages/tools/misc/AppIconTool')),
  },
  {
    id: 'image-compress',
    name: '图片压缩',
    group: 'common',
    desc: '批量压缩 PNG / JPG / WebP，效果接近 TinyPNG；本机完成不上传，没有张数限制，可拖整个 res 目录。',
    keywords: ['image', 'compress', 'png', 'jpg', 'jpeg', 'webp', 'tinypng', 'pngquant', 'optimize', 'res', '图片', '压缩', '瘦身', '切图', '体积'],
    icon: ImageDown,
    component: lazy(() => import('../pages/tools/misc/ImageCompressTool')),
  },
  {
    id: 'random-string',
    name: '随机字符串生成',
    group: 'common',
    desc: '按选定字符集批量生成随机串，可排除易混淆字符、限定每类必现，适合造密码与 token。',
    keywords: ['random', 'rand', 'string', 'password', 'token', 'key', 'uuid', 'nonce', 'salt', '随机', '随机字符串', '密码', '口令', '密钥', '验证码'],
    icon: KeyRound,
    component: lazy(() => import('../pages/tools/misc/RandomStringTool')),
  },
  {
    id: 'hashcode',
    name: 'HashCode 生成',
    group: 'common',
    desc: '按 Java String.hashCode() 算哈希，支持批量与冲突检测，结果与 JVM 一致。',
    keywords: ['hashcode', 'hash', 'java', 'string', '哈希', '散列', '校验'],
    icon: Hash,
    component: lazy(() => import('../pages/tools/misc/HashCodeTool')),
  },
  {
    id: 'color',
    name: '颜色转换',
    group: 'common',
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
