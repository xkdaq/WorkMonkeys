# WorkMonkeys · 开发者工具箱

平时开发要用的小工具集合，纯前端静态站，**所有计算都在浏览器本地完成**，输入内容不上传任何服务器 —— 贴密钥、贴生产环境的 JSON 都不用犹豫。

## 已有工具（9 个）

| 分组 | 工具 | 说明 |
| --- | --- | --- |
| 工作开发区 | 配置生成器 | 从配置文本提取 key=value（中文冒号、不缩进、URL 并排、只给一部分都能认），后台 / 中转密钥缺失可自动生成（aes_key 16/24/32 位可选），入口域名经公共 DNS 解析成 IP；可按标准格式回填并保存到服务器存档，按任意内容搜索历史配置 |
| | 行为打点映射 | md5(package_keys + 字段名) 取末尾 N 位加前缀，批量生成字段混淆映射表 |
| | PushKey 映射 | md5(packageKey + 字段名) 取末尾 N 位、前缀包首字符，配 6 位随机前缀生成推送字段映射表 |
| 常用工具 | JSON 格式化 / 校验 | 美化、压缩、键名排序、转义/反转义，报错定位到行列 |
| | Base64 编解码 | UTF-8 文本 / 文件 Data URL，支持 URL-safe，识别图片自动预览 |
| | AES / DES 加解密 | AES/DES/3DES/Rabbit/RC4，模式、填充、密钥与 IV 编码全可选 |
| | App 图标生成 | 传 1024×1024 源图，导出 iOS / Android / macOS / watchOS / Web 全套尺寸并打包 zip |
| | 图片压缩 | 批量压缩 PNG / JPG / WebP，PNG 量化成 256 色调色板（和 TinyPNG 同类做法），可拖整个 res 目录，打包 zip 时保留目录结构，支持左右对比原图 |
| | 颜色转换 | HEX/RGB/HSL 互转、透明度滑块（%↔Alpha 十六进制）+ Android / Compose / iOS 写法 + 对比度检测 |

早期版本还带过 JSON↔YAML、JSONPath、JWT、哈希、HMAC、RSA、时间戳、Cron、正则、Diff、二维码、UUID 等
十七个工具，因为用不上已在 2026-09-05 移除。需要时从 git 历史里取回页面文件、在 `TOOLS` 里重新注册即可。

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

### 深链接为什么需要额外处理

站点是单页应用，磁盘上只有一个真实的 `index.html`。`/t/json-formatter` 这类地址在磁盘上并不存在：

- **站内点击**不会请求服务器，React Router 在浏览器内部切换，所以一直正常；
- **直接访问或刷新**会真的向服务器请求该路径，服务器找不到文件就返回自己的 404，React 根本没机会运行。

本项目对此做了两层保障，任选其一即可，同时存在也没有冲突：

1. **服务器回落**（推荐）：把未命中的路径交给 `index.html`，见下面的 Nginx / Caddy 配置。一次配置，以后新增工具无需再管。
2. **构建时预生成**（默认已启用）：`npm run build` 的最后一步会执行 [scripts/gen-static-routes.mjs](scripts/gen-static-routes.mjs)，为每个工具生成 `dist/t/<id>/index.html`。这样磁盘上真的存在对应文件，即使服务器没配回落也能直接访问深链接（会有一次补尾斜杠的 301）。**代价是每新增一个工具都要重新构建并部署。**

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

### 配置存档服务

配置生成器的「保存」和「服务器存档」需要一个小后端：[server/config-store.mjs](server/config-store.mjs)，
零依赖的 Node 脚本（Node 18+），nginx 把 `/api/` 转给它。没部署它时站点其余功能照常，
只是保存和存档列表会提示「服务器上还没部署存档服务」。

- **怎么存**：按包名归档，每个包一个 JSON 文件。每次保存追加一个版本（最多留 50 个），内容和上一版一样就不新增；旧版本不会被覆盖。
- **怎么搜**：包名、应用名和**所有历史版本**的正文都参与搜索，空格隔开多个词表示要同时命中。只在旧版本里命中的会标出是哪个版本。
- **口令**：存档里有 package_key / sign_key / aes_key，所以所有接口都要口令（环境变量 `CONFIG_STORE_TOKEN`，至少 8 位）。
  页面上输入一次，记在本机浏览器里。同一 IP 10 分钟内错 20 次会先被拒绝。**站点务必先上 HTTPS**，否则口令和密钥是明文传输。

部署（systemd，详见 [deploy/config-store.service](deploy/config-store.service) 开头的注释）：

1. 把 `server/config-store.mjs` 传到服务器 `/opt/workmonkeys/config-store.mjs`
2. 建口令文件 `/etc/workmonkeys-config-store.env`（权限 600），写一行 `CONFIG_STORE_TOKEN=你的口令`
3. 装上 `deploy/config-store.service` 并 `systemctl enable --now config-store`
4. nginx 加上 [deploy/nginx.conf](deploy/nginx.conf) 里的 `location /api/` 段，`nginx -s reload`

数据在 `/var/lib/workmonkeys-config-store/`，记得备份。

本地开发：

```bash
CONFIG_STORE_TOKEN=local-dev-token npm run store
```

再另开一个终端 `npm run dev`，Vite 会把 `/api` 转到 `127.0.0.1:8787`。本地数据写在项目里的 `config-store-data/`（已在 `.gitignore` 里）。

## 维护字段词表

「行为打点映射」和「PushKey 映射」的字段词表**不在代码里**，而是静态资源文件：

```
public/data/tracking-fields.json   →  构建后落到  dist/data/tracking-fields.json   （行为打点映射）
public/data/push-key-fields.json   →  构建后落到  dist/data/push-key-fields.json   （PushKey 映射）
```

两个文件格式相同、加载逻辑共用 [src/lib/field-list.ts](src/lib/field-list.ts)，下面的说明对两者都适用。

页面每次打开都会去读对应文件（带 `no-cache`，改完刷新就能看到新内容）。所以要加字段有两条路：

1. **直接改服务器上的 `dist/data/*.json`** —— 保存后刷新页面即生效，不需要重新构建、不需要重新部署，所有人打开都是新的。
2. 改项目里的 `public/data/` 下对应文件，再正常构建部署。

文件格式（`fields` 之外的字段只是给人看的注释）：

```json
{
  "updatedAt": "2026-09-06",
  "fields": ["modular", "page", "start_time"]
}
```

也接受直接写成一个字符串数组。空行、重复项会自动忽略。

> **注意**：走第 1 条路时，下次部署新的 `dist/` 会把服务器上的改动覆盖掉。改完记得同步回项目里的
> `public/data/`；或者部署时排除整个目录，例如
> `rsync -av --exclude 'data/' dist/ 服务器目录/`。

两个工具页面上的「字段词表」都是**只读**的：点开能看到当前有多少个字段、具体是哪些，并可整份复制；
增删一律去改上面那两个文件。弹窗里的「重新加载」会重新拉一次文件，改完不用刷新整页也能看到最新的。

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
     group: 'common',                     // work | common
     desc: '首页卡片上的说明',
     keywords: ['mytool', '关键字'],       // 搜索用，建议中英文都写
     icon: Wrench,                        // 来自 lucide-react
     component: lazy(() => import('../pages/tools/misc/MyTool')),
   }
   ```

3. 完事。首页卡片、侧边栏、搜索、路由、懒加载分包都会自动带上。

新增分组则在同文件的 `GROUPS` 里加一项。

## 约定

- **默认不发请求。** 工具一律纯前端实现，"数据不出浏览器"要能兑现。目前唯一的例外是
  **配置生成器**：它需要把入口域名发给公共 DNS（阿里 / Cloudflare / Google）换取 IP，
  发出去的只有域名本身，配置正文不参与请求，并且页面上提供了关掉联网解析的开关。
  另外它的「保存」会把配置正文发到**本站自己的**存档服务（要口令，见上面的「配置存档服务」），不发给任何第三方，不点就不发。
  再加联网能力时按同样标准处理：只发必要的最小信息、在界面上写清楚、可关闭。
- **主题色走 CSS 变量。** 定义在 [src/index.css](src/index.css)，Tailwind 里用 `bg-surface` / `text-muted` / `border-line` 这类语义类名，不要写死颜色，否则浅色主题会崩。
- **出错要说人话。** 解析类工具尽量给出「错在第几行第几列」这种可定位的信息，而不是原样抛 `SyntaxError`。

## 技术栈

Vite 8 · React 19 · TypeScript 6 · Tailwind CSS 4 · React Router 7

计算相关：crypto-js（AES/DES 与 MD5）、fflate（图标包 zip）。
