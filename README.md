# lgStudio

一个**纯静态**的 LangGraph 调试台：连接远程 LangGraph 服务器，把图拓扑画在画布上，实时点亮执行中的节点，查看线程每一个 run 的 checkpoint、状态变化和报错，并在断点处人工接管。

没有本地服务端、没有反向代理、没有内置 demo agent —— 只有一份可直接托管的 SPA，浏览器直连你填写的服务器地址。

## 功能

- **图拓扑**：dagre 自动布局，节点按 8 组浅色相循环上色，`__start__` / `__end__` 固定灰色；运行状态只用边框和光晕叠加，不覆盖节点本色。
- **多线程**：左侧线程列表，分页加载，显示每个线程最后的状态；切换线程不会打断别的线程正在跑的 run。
- **运行分组**：检查器「运行」页签按 run 归组（借鉴 LangSmith thread 视图），一个线程多个 run 时按时间倒序展示状态、耗时、错误、参与的节点胶囊与「当前查看」标记。
- **检查点与时间旅行**：逐 checkpoint 查看完整 state，点「查看状态」进入只读预览（紫色横幅 +「回到最新」），并可按 checkpoint 时间戳推导每步与每个节点的耗时。
- **失败定位**：运行出错的节点标红，点开即可看到报错原文，不用翻日志。
- **数据流追踪**：基于相邻 checkpoint 做快照 diff，逐节点看这一步改动了哪些 state 字段。
- **人工断点**：按节点勾选「之前 / 之后」中断（等价 `interrupt_before` / `interrupt_after`），运行到该处停下，节点上出现继续按钮；继续执行异步提交给服务器，切走再切回来仍然继续。
- **亮 / 暗主题**：顶栏按钮切换，选择记在浏览器里，首帧脚本保证不闪屏。
- **中英双语**：默认中文，顶栏 `中文 / EN` 切换，文案集中在 `web/src/i18n/messages.ts`。
- **本地记忆**：服务器地址、api key、主题、语言、断点配置、上次选的图都存在 localStorage（`lgstudio.*` 前缀），刷新后继续上次的状态。

## 快速开始

```bash
npm install
npm run dev     # http://127.0.0.1:5173/lg-studio/
```

注意 `vite.config.ts` 的 `base` 是 `/lg-studio/`，与 GitHub Pages 项目站点路径一致，所以本地开发也要带这个前缀访问。

首次打开会弹出服务器对话框，填入远程 LangGraph 地址（如 `https://lg.example.com`）和可选的 `x-api-key`。地址与 key 都存在该浏览器里。

其他命令：

```bash
npm run build       # 产出 dist/
npm run preview     # 预览构建产物 http://127.0.0.1:4173/lg-studio/
npm run typecheck
npm test
```

## 连接远程 LangGraph

浏览器直接跨域请求服务器，所以对方必须允许页面所在域名（含 `Authorization` / `x-api-key` 头）：

- **LangGraph Platform / LangSmith 部署**：确认部署允许浏览器来源，或在前面放一层允许 CORS 的网关。
- **自托管 `langgraph dev` / 自托管 API**：本地开发默认宽松，反向代理后面要记得放行 `Origin`。

想把默认服务器打进构建产物，设置环境变量：

```bash
VITE_LG_STUDIO_SERVER=https://lg.example.com npm run build
```

它只作为初始条目写入，用户自己添加的服务器仍然优先。

## 断点与继续执行

运行面板标题右侧的暂停图标打开断点面板，按节点勾选 **之前 / 之后**，或一键「全部中断」。这些随创建 run 一起发给服务器：

1. 运行到勾选的节点前（或后）停下，事件流结束但线程仍有 `next`；
2. 画布上该节点标记为「已中断」，且节点上出现继续执行按钮；
3. 点继续时以同一组断点再发一次 run，于是会在下一个断点处再停一次。

断点按图保存在 `lgstudio.breakpoints.v1`，换图不会串。继续执行是异步提交，切到别的线程也不会影响它。

注意这依赖服务器接受创建 run 时的 `interrupt_before` / `interrupt_after`；若网关过滤掉这两个字段，运行会一次跑完。

## 部署到 GitHub Pages

仓库自带 [`.github/workflows/pages.yml`](.github/workflows/pages.yml)：

1. 推到 `main` 分支即触发。
2. 工作流里 `actions/configure-pages` 带 `enablement: true`，会自行开启 Pages（仓库需要允许 Actions 使用 Pages 权限）。
3. 需要默认服务器时，在 **Settings → Secrets and variables → Actions → Variables** 加一个 `LG_STUDIO_SERVER`。
4. 站点地址 `https://<user>.github.io/lg-studio/`。

`base: '/lg-studio/'` 与项目站点路径一致；页面没有前端路由，不需要 `404.html`。

## 目录

| 路径 | 内容 |
|---|---|
| `web/index.html` | 入口，含存储键迁移与首帧主题脚本 |
| `web/src/api/` | LangGraph HTTP 客户端与 SSE 解析 |
| `web/src/state/` | 服务器、主题、语言、线程、run、断点 |
| `web/src/i18n/` | 中英文文案与切换 |
| `web/src/components/` | 画布、检查器、运行面板、断点面板、顶栏 |
| `web/src/lib/layout.ts` | dagre 布局 |
| `web/src/lib/trace.ts` | 按 run 归组、耗时与快照 diff |
| `web/src/styles.css` | 设计令牌与两套主题 |

## 配色与形状

界面按 **Material Design 3** 的语义色角色组织，而不是散落的十六进制值：主色只留给每个区域最高优先级的动作（运行、继续、选中 tab），次要容器用于选中行与分段控件，错误 / 警告 / 成功各有独立容器与前景色。`:root` 是暗色角色表，`[data-theme='light']` 覆盖同名 token，旧变量名（`--bg`、`--text` 等）作为角色别名保留，组件无需关心当前主题。

形状走统一尺度 `--shape-xs/sm/md/lg/xl`（4/8/12/16/28）：chip 与徽章用 xs，输入框与按钮用 sm/full，卡片与图节点用 md，对话框用 xl。组件不得自造新的圆角值。

节点身份仍是 8 组 `--node-fill / --node-line / --node-ink`（青、蓝、绿、紫、天蓝、橙、粉、靛），与「运行状态」的描边叠加互不覆盖：颜色说明这是哪一步，描边说明它跑到哪了；`__start__` / `__end__` 保持中性灰，不参与分色。

## 字体与排版

字体按字符回退，而不是给整段文字锁一个字体：

| 角色 | 字体 |
|---|---|
| 拉丁字母、数字、符号 | Roboto Variable（Fontsource 自托管，拉丁子集 43KB） |
| 简体中文 | Source Han Sans SC（本机已装时优先）→ Noto Sans SC Variable（自托管）→ PingFang SC / Microsoft YaHei（系统） |
| 代码、ID、JSON | Roboto Mono Variable（自托管，33KB）+ 系统等宽回退 |

`web/src/styles.css` 顶部的 `--font-sans` / `--font-mono` 是唯一定义处，组件不得另写字体栈。Roboto 没有 CJK 字形，浏览器会逐字符跳到中文族，所以「中文界面 + 英文节点名 + 数字」天然各用各的，不会出现中文被西文字体拉窄的情况。

字号、字重、行高同样是 token：`--text-2xs(10) … --text-3xl(24)`、`--weight-regular/medium/semibold/bold`、`--leading-tight/snug/normal/relaxed`。按钮固定 32px 高、13px 字号；正文 13px / 1.55；标题 1.25。数字用 `.numeric`（或已内置的耗时、step、计数元素）开启 `tabular-nums`，刷新时不抖动。

字体加载：Fontsource 包在 `main.tsx` 里 import，构建时哈希进 `assets/`，不依赖任何 CDN；`font-display: swap` 保证断网或字体缺失时先用系统字体显示。Noto Sans SC 由 Fontsource 切成 101 个 unicode-range 子集，浏览器只下载页面实际出现字符所属的子集——中文界面实测一次加载 10 个子集、约 594KB（含 Roboto 与 Roboto Mono），且缓存后不再请求。没有 `preload`，中文不会拖慢首屏 HTML/JS。

## License

MIT，见 [LICENSE](LICENSE)。
