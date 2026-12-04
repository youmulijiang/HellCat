# HellCat 项目长期笔记

## 项目定位
浏览器安全测试工具箱扩展（Hellcat，v1.0.0，MIT）。面向安全测试/渗透测试人员，把抓包重放、WS 测试、API 测试、漏洞扫描、编码、Payload、数据生成、报告编写、信息收集、Cookie/注入/Dork/URL 多开等能力整合进浏览器工作流。建议在已授权目标使用。

## 技术栈
- 框架：WXT 0.20（多浏览器扩展框架，默认 Chrome，可 `-b firefox`），MV3 Service Worker
- UI：React 19 + antd 6 + Tailwind CSS 4（`@tailwindcss/vite`），lucide / @ant-design/icons
- 语言/构建：TypeScript 5.9、Vite（WXT 内置）、pnpm 9、Node 24（CI）
- 状态：Zustand（内存态，如 usePacketStore/useWsStore）；Dexie/IndexedDB（持久化：injectDb、proxyDb、reportDb、urlScreenshotDb）
- 其他：i18next + react-i18next（zh-CN/en-US，资源在 lib/i18n/resources）、axios、react-query、zod、crypto-js/jose/jsencrypt、faker、diff、marked + @uiw/react-md-editor、html2pdf.js、dompurify、fuse.js、nanoid
- 测试/质量：Vitest（test，当前无测试用例 passWithNoTests）、ESLint 10、`tsc --noEmit`（compile）；GitHub Actions CI = checkout + pnpm + compile + test
- 项目约定（.augment/rules/rule.md）：UI 用 antd，CSS 用 Tailwind，能用 NPM 包就用 NPM 包

## 架构
- 入口（entrypoints/）：background.ts（核心引擎）、content.ts（VueCrack/Inject/区域选择）、info-collect.content.ts（按需扫描，移植自 SnowEyes）、vue-detector.ts（web_accessible_resource，注入页面上下文 postMessage 通信）、devtools/ + devtools-panel/（F12 面板，10 个懒加载模块）、popup/（9 个懒加载 Tab）
- 通信：DevTools ↔ Background 用 `browser.runtime.connect({name:'hellcat-devtools'})` 长连接 Port，消息类型见 types/messaging.ts；Popup ↔ Content/Background 用 `browser.runtime.sendMessage` 短消息（action 字段）；共享类型在 types/
- 抓包实现：Background 用 CDP `browser.debugger.attach` + `Fetch.enable` 拦截请求（Fetch.requestPaused → 放行/改包/丢弃 via Fetch.continueRequest/failRequest），被动抓包用 DevTools `browser.devtools.network.onRequestFinished`（HAR）；重放走 background 的 fetch（注意 Cookie 头会被浏览器丢弃并提示）；WS 用 CDP Network 域事件监控 + Runtime.evaluate 注入 hook（hook WebSocket.prototype.send / message）实现帧拦截与重放
- UI 层组件在 components/（devtools 各模块 + popup 各面板）；Hooks 在 hooks/（useNetworkCapture、useWebSocket、useCookies、useInject、useProxy、useVueCrack）；配置在 config/（dork-engines、info-collect-patterns/filters）；lib/（i18n、zip）
- 关键设计点：抓包 store 上限 500 包（MAX_PACKETS），请求编辑有 undo/redo 状态机（10 步）；拦截/WS 监控按 tab 用 Set 管理，多 tab 共享 debugger attach 需互斥 detch；URL 轮播/截图状态由 storage + alarms 持久化，支持中断恢复
