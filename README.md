# 诗色 VerseColor · 中华诗词色彩库

以「色」为线索整理中华诗词：把诗句中出现的传统色抽出来，映射到 GB/T 31430—2015 的 164 个国标色，并围绕颜色、诗人、朝代、情绪、季节、地域做检索与可视化。

> 本项目使用 Vite + React + TypeScript + Supabase 构建，前端可直接部署为纯静态站点。

![首页](docs/screenshots/home.png)

## 功能

- **色彩检索**：按朝代、诗人、情绪、季节、地域、意象、关键词、色系 8 个维度筛选，支持排序与分页。
- **色彩详情**：国标色号、HEX/RGB/HSL、色系、诗词集锦、多句对照、文化解读、配色推荐。
- **诗词对比**：同一场景下不同颜色/诗句的并排比较。
- **诗人**：历代诗人列表与详情，展示诗人用色偏好、代表作与色彩解读。
- **可视化**：诗人—色彩网络、朝代色彩分布、情绪/意象色彩、词云与热力图等。
- **我的色彩库**：登录后收藏颜色与诗句（Supabase Auth + RLS）。
- **中英双语**：内置 i18n，支持简中/英文切换。
- **国风 UI**：宣纸质感、水墨配色、自定义光标、响应式布局。

| 检索 | 色彩详情 |
|---|---|
| ![检索](docs/screenshots/search.png) | ![详情](docs/screenshots/color-detail.png) |

| 可视化 | 移动端 |
|---|---|
| ![可视化](docs/screenshots/visualization.png) | ![移动端](docs/screenshots/mobile.png) |

## 技术栈

- Vite 8 + React 18 + TypeScript 5
- Tailwind CSS 3 + shadcn/ui（Radix UI）
- Supabase（Postgres + Auth + RLS + RPC）
- Recharts / 自绘 SVG 可视化
- react-router 7、react-hook-form + zod、sonner

## 数据规模

仓库 `data/` 目录附带了一份完整的数据备份（CSV，UTF-8）：

| 表 | 行数 | 说明 |
|---|---:|---|
| `color` | 164 | GB/T 31430 国标色 |
| `tang_author` | 2,544 | 诗人 |
| `tang_poem` | 40,087 | 唐诗 |
| `poem_sentence` | 125,133 | 诗句 |
| `poem_sentence_color_rel` | 224,630 | 诗句—颜色关系 |
| `tang_poem_annotation` | 40,087 | 白话译文与赏析 |
| `tang_poem_volume` | 900 | 诗集卷目 |
| `author_alias` | 1,385 | 诗人别名 |
| `alias_type` | 7 | 别名类型 |

> 前端不会读取 `data/`，它只用于备份/迁移。运行时数据来自 Supabase。导入方法见 [docs/数据导入.md](docs/数据导入.md)。

## 本地运行

要求 Node.js ≥ 20、pnpm 10。

```bash
# 1. 安装依赖（锁文件已修复为公共 npm 源）
pnpm install --frozen-lockfile --ignore-scripts

# 2. 配置环境变量
cp .env.example .env
# Windows: copy .env.example .env
# 然后填入你的 VITE_SUPABASE_URL 与 VITE_SUPABASE_ANON_KEY

# 3. 启动
pnpm dev
```

打开 http://127.0.0.1:5173。

> 注意：`vite.config.ts` 是秒哒平台导出时留下的配置，依赖平台插件；本项目实际使用 `vite.deploy.config.ts`，`package.json` 的脚本已经指向它。

## 构建

```bash
pnpm build      # 输出到 dist/
pnpm preview    # 本地预览构建产物
pnpm typecheck  # TypeScript 类型检查
pnpm lint       # Biome
```

## 部署

### Vercel / Netlify

仓库根目录已带 `vercel.json` / `netlify.toml`，导入仓库即可，构建命令：

```bash
pnpm build
```

输出目录：`dist`。环境变量只需 `VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`。

### GitHub Pages

已提供 `.github/workflows/deploy-pages.yml`，构建完成后把 `dist/` 推送到 `gh-pages` 分支：

1. 在仓库 Settings → Pages → Build and deployment，Source 选择 **Deploy from a branch**；
2. 分支选择 `gh-pages`，目录选 `/ (root)`；
3. 在 Settings → Secrets and variables → Actions 添加：
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. push 到 `main` 即可自动构建并更新 `gh-pages`。

当前仓库对应的网址是 `https://yao-ke-212.github.io/versecolor/`。构建时 base 固定为 `/versecolor/`，并生成 `404.html` 以支持前端路由直达（直接访问子路由会返回 404 状态码，但页面能正常渲染）。

### 自有服务器 / Nginx

把 `dist/` 上传后配置 SPA 回退：

```nginx
location / {
  try_files $uri $uri/ /index.html;
}
```

## 目录结构

```
src/
  components/   通用组件、布局、shadcn/ui
  contexts/     认证、语言、插图任务
  data/         诗人静态资料（头像、简介）
  db/           Supabase 客户端
  i18n/         中英文文案
  lib/          颜色、诗句、数据处理工具
  pages/        页面（首页/检索/详情/可视化/诗人/登录…）
  routes.tsx    路由表
public/         静态资源
data/           数据备份 CSV（不参与前端运行）
supabase/       建表 SQL、RLS、RPC、物化视图
docs/           产品说明、数据导入、截图
```

## 安全说明

- **前端只使用 `VITE_SUPABASE_ANON_KEY`**，它本来就会出现在浏览器里，安全性由 RLS 保证。
- **绝对不要把 `service_role` key 写进前端或 `.env`**。本仓库已移除该密钥，`.env` 也已加入 `.gitignore`。
- 如果曾经把带 `service_role` key 的源码/压缩包发给别人，请到 Supabase 后台 **重置该密钥**，并清理 Git 历史。

## 已知问题 / 待办

- 页面 `document.title` 目前为空（`PageMeta` 组件尚未接入真实页面）。
- 首页 JS 约 1.9 MB（gzip 630 KB），可按路由懒加载拆包。
- 诗人页一次性渲染全部诗人，DOM 较重，建议虚拟列表/分页。
- `supabase/schema.sql` 中 `refresh_viz_mvs()` 使用了 `REFRESH ... CONCURRENTLY`，但部分物化视图没有唯一索引；首次导入请按 `docs/数据导入.md` 的非并发方式刷新。
- 未添加 ErrorBoundary，运行时报错会白屏。

## 致谢

古诗文本与诗人资料来自公开古籍语料；颜色标准参考 GB/T 31430—2015《中国传统色色名及色度特性》。本项目仅用于学习与研究。
