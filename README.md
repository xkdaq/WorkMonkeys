# WorkMonkeys · 开发者工具箱

平时开发要用的小工具集合，纯前端静态站，**所有计算都在浏览器本地完成**，输入内容不上传任何服务器 —— 贴密钥、贴生产环境的 JSON 都不用犹豫。

## 已有工具（21 个）

| 分组 | 工具 | 说明 |
| --- | --- | --- |
| JSON / 数据结构 | JSON 格式化 / 校验 | 美化、压缩、键名排序、转义/反转义，报错定位到行列 |
| | JSON ↔ YAML | 双向转换，YAML 侧支持多文档 |
| | JSON → TypeScript | 推导 interface / type，数组元素字段自动合并为可选 |
| | JSONPath 查询 | 表达式取值或取路径，附常用表达式速查 |
| 编解码 | Base64 编解码 | UTF-8 文本 / 文件 Data URL，支持 URL-safe，识别图片自动预览 |
| | URL 编解码 | encodeURIComponent 与 encodeURI 两种口径，附 URL 拆解表 |
| | HTML 实体 | 编码可选只转必要字符或连非 ASCII 一起转；解码走浏览器原生解析 |
| | Unicode / 转义 | `\uXXXX`、`\xXX`、`&#NNN;`、`U+XXXX` 互转，附码点明细 |
| | JWT 解析 | 拆 Header/Payload/Signature，时间字段换算，HS256/384/512 本地验签 |
| | 进制 / Hex 转换 | 文本 ↔ Hex 字节，以及 2/8/10/16 进制数值互转 |
| 哈希与加解密 | 哈希摘要 | MD5 / SHA-1 / SHA-224/256/384/512 / SHA3 / RIPEMD-160，支持文件 |
| | HMAC 签名 | 密钥可按 UTF-8 / Hex / Base64 解析，输出 Hex 或 Base64 |
| | AES / DES 加解密 | AES/DES/3DES/Rabbit/RC4，模式、填充、密钥与 IV 编码全可选 |
| | RSA 加解密 | 生成密钥对、公钥加密/私钥解密、私钥签名/公钥验签 |
| 开发杂项 | 时间戳转换 | 秒/毫秒自动识别，多时区显示，相对时间 |
| | Cron 表达式 | 中文解释 + 推算接下来 N 次执行，支持 5 位与 6 位（带秒） |
| | 正则测试 | 实时高亮、分组与命名分组表、替换预览 |
| | 文本对比 Diff | 按行 / 词 / 字符，可忽略大小写与空白 |
| | 二维码生成 / 识别 | 生成可下载 PNG，也能上传截图反解 |
| | UUID / 随机串 | UUID v4、NanoID 风格、Hex 随机、强随机密码 |
| | 颜色转换 | HEX/RGB/HSL 互转 + Android / Compose / iOS 写法 + 对比度检测 |

## 本地开发

```bash
npm install
npm run dev        # http://localhost:5173
```

其他命令：

```bash
npm run build      # 类型检查 + 产出 dist/
npm run preview    # 本地预览构建产物
npm run lint       # oxlint
```

## 部署

构建产物是纯静态文件，把 `dist/` 整个目录传到站点根目录即可。

```bash
npm run build
```

因为用的是 HTML5 History 路由（`/t/json-formatter` 这类地址），**服务器必须把找不到的路径回落到 `index.html`**，否则刷新工具页会 404。

### Nginx

参考 [deploy/nginx.conf](deploy/nginx.conf)，关键是这段：

```nginx
location / {
    try_files $uri $uri/ /index.html;
}
```

### Caddy

```caddy
tools.example.com {
    root * /var/www/workmonkeys
    encode gzip zstd
    try_files {path} /index.html
    file_server
}
```

### 静态托管平台

Vercel / Netlify / Cloudflare Pages 直接连仓库即可，构建命令 `npm run build`，产物目录 `dist`。这类平台默认就有 SPA fallback，无需额外配置。

### 部署到子目录

如果不是挂在域名根路径，而是 `example.com/tools/`：

1. `vite.config.ts` 里把 `base` 改成 `'/tools/'`
2. `src/main.tsx` 的 `<BrowserRouter>` 加上 `basename="/tools"`

## 新增一个工具

三步，不需要动路由：

1. **写页面** —— 在 `src/pages/tools/<分组>/` 下新建组件，用 `ToolShell` 包一层，UI 组件从 `src/components/ui` 取：

   ```tsx
   import ToolShell from '../../../components/ToolShell'
   import { Panel, TextArea, CopyButton } from '../../../components/ui'

   export default function MyTool() {
     return (
       <ToolShell title="我的工具" desc="一句话说明">
         <Panel title="输入">…</Panel>
       </ToolShell>
     )
   }
   ```

2. **注册** —— 在 [src/lib/tools.ts](src/lib/tools.ts) 的 `TOOLS` 数组里加一项：

   ```ts
   {
     id: 'my-tool',                       // 路由是 /t/my-tool
     name: '我的工具',
     group: 'misc',                       // json | encode | crypto | misc
     desc: '首页卡片上的说明',
     keywords: ['mytool', '关键字'],       // 搜索用，建议中英文都写
     icon: Wrench,                        // 来自 lucide-react
     component: lazy(() => import('../pages/tools/misc/MyTool')),
   }
   ```

3. 完事。首页卡片、侧边栏、搜索、路由、懒加载分包都会自动带上。

新增分组则在同文件的 `GROUPS` 里加一项。

## 约定

- **不发请求。** 工具一律纯前端实现，需要联网的功能不收进来，这样"数据不出浏览器"才是可信的承诺。
- **主题色走 CSS 变量。** 定义在 [src/index.css](src/index.css)，Tailwind 里用 `bg-surface` / `text-muted` / `border-line` 这类语义类名，不要写死颜色，否则浅色主题会崩。
- **出错要说人话。** 解析类工具尽量给出「错在第几行第几列」这种可定位的信息，而不是原样抛 `SyntaxError`。

## 技术栈

Vite 8 · React 19 · TypeScript 6 · Tailwind CSS 4 · React Router 7

计算相关：crypto-js（哈希/HMAC/对称加密）、jsencrypt（RSA）、js-yaml、jsonpath-plus、diff、cronstrue、qrcode + jsQR。
