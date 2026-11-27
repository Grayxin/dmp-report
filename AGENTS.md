# AGENTS.md

本文件面向参与本项目开发与维护的 AI Coding Agents，帮助你快速理解架构、约定、关键业务规则与避坑点。

## 1. 核心架构原则

- **零外部依赖（强约束）**：本项目为纯 Node.js（内置 `http` / `fs` / `path` / `zlib` / `url`）+ 原生 HTML/CSS/JS，**无任何第三方 npm 包，无外部 CDN 引用**。请勿随意引入需要 `npm install` 的依赖或外链 JS/CSS，以保证内网/离线环境直接双击 `start.bat` 即可运行。
- **离线单文件报告**：生成的用户故事报告与缺陷报告 HTML 必须 100% 自包含（使用纯内联 SVG 实现所有扇形/环形图与条形图），双击文件即可离线打开交互。
- **本地 JSON 持久化**：所有业务数据与报告文件均保存在项目本地目录（`data/`、`reports/`），无外部数据库。

## 2. 目录结构与文件职责

```text
e:\code\dmp周会信息整理\
├── server.js                      # 纯 Node HTTP 服务、静态资源托管、multipart 解析与全部 REST API
├── start.bat                      # Windows 一键启动脚本（打开浏览器 + node server.js）
├── start-tunnel.bat               # Windows 一键启动脚本（本地服务 + cloudflared tunnel 并打印临时公网地址）
├── package.json                   # 元信息（dependencies 为空）
├── lib/
│   ├── excelReader.js             # 零依赖表格解析器（支持 .xlsx ZIP/OOXML、RFC4180 .csv 自动 UTF-8/GB18030 识别、HTML/XML 伪装 .xls）及 .xlsx 生成器
│   ├── parser.js                  # 用户故事 Excel 解析、大迭代版本号聚合、提醒与统计计算
│   ├── reportGenerator.js         # 生成独立离线「用户故事 HTML 报告」（含纯 SVG 图表与前端筛选）
│   ├── defectParser.js            # 缺陷 Excel 解析、Web/App 端归类、缺陷类型/人员占比及未闭环分析
│   ├── defectReportGenerator.js   # 生成独立离线「缺陷分析 HTML 报告」（含纯 SVG 图表与多维筛选）
│   ├── standupStore.js            # 周一早会本地存储（data/standups.json）读写与 11 期历史种子数据
│   ├── memberStore.js             # 人员与职位本地存储（data/members.json、data/roles.json）及级联更新逻辑
│   └── categoryStore.js           # 早会板块类型本地存储（data/categories.json）及引用保护删除校验
├── public/
│   ├── index.html / styles.css / app.js          # 路由 /         — 迭代与缺陷报告上传及历史归档页
│   ├── standup.html / standup.css / standup.js   # 路由 /standup  — 周一早会展示/投屏/快捷录入页
│   └── settings.html / settings.css / settings.js # 路由 /settings — 系统设置页（子模块：人员管理、板块管理；/members 兼容指向此页）
├── data/                          # 运行时本地数据（修改测试时注意勿覆盖用户真实数据）
│   ├── standups.json              # 早会记录列表（按日期倒序）
│   ├── members.json               # 团队成员列表（已预置 32 位成员）
│   ├── roles.json                 # 可选职位列表
│   └── categories.json            # 早会板块类型与配色列表
├── reports/                       # 自动生成的带时间戳独立 HTML 报告归档目录
├── sample_data/                   # 示例用户故事与缺陷 .xlsx 文件
└── scripts/                       # 示例 .xlsx 生成脚本（create-sample.js、create-defect-sample.js）
```

## 3. 页面路由与 API 清单

| 类型 | 路径 | 说明 |
| :--- | :--- | :--- |
| 页面 | `GET /` | 迭代与缺陷报告平台（`public/index.html`） |
| 页面 | `GET /standup` | 周一早会看板（`public/standup.html`） |
| 页面 | `GET /settings` | 系统设置页（`public/settings.html`，含人员管理与板块管理；`/members` 兼容指向此页） |
| 报告 | `POST /api/generate` | 接收 `multipart/form-data`（`storyFiles` 和/或 `defectFiles`），生成对应 HTML 报告并落盘 `reports/` |
| 报告 | `GET /api/reports` | 列出 `reports/*.html`（自动标注 `reportType: 'story' \| 'defect'`） |
| 报告 | `GET /reports/:filename` | 在线预览已生成的独立 HTML 报告 |
| 报告 | `GET /api/reports/:filename/download` | 下载 HTML 报告 |
| 报告 | `DELETE /api/reports/:filename` | 删除指定报告 |
| 早会 | `GET /api/standups` / `POST /api/standups` | 获取全部早会 / 新建早会 |
| 早会 | `PUT /api/standups/:id` / `DELETE /api/standups/:id` | 更新早会（含展示态快捷切换状态） / 删除早会 |
| 早会 | `GET /api/standups/export` | 导出全部早会 `json` 备份 |
| 人员 | `GET /api/members` / `POST /api/members` | 获取成员+职位列表 / 新增成员 |
| 人员 | `PUT /api/members/:id` / `DELETE /api/members/:id` | 更新成员姓名或职位 / 删除成员 |
| 职位 | `POST /api/roles` / `PUT /api/roles` / `DELETE /api/roles/:name` | 新增 / 重命名（级联更新成员） / 删除职位（级联清空受影响成员职位） |
| 板块 | `GET /api/categories` / `POST /api/categories` | 获取板块列表（含早会引用计数） / 新增板块 |
| 板块 | `PUT /api/categories/:id` / `DELETE /api/categories/:id` | 修改板块名称/图标/配色 / 删除板块（已被任意早会引用时拒绝删除） |

## 4. 已确定的业务规则与防回归约束

修改代码时请务必遵守以下已与用户确认的规则：

1. **用户故事报告（`lib/parser.js` / `lib/reportGenerator.js`）**
   - **禁止在界面任何位置展示「计划人天」**（包括 KPI、分组表、提醒表、明细表、排序与 CSV 导出）。
   - **不要添加**「计划提测节奏与波峰分布」和「开发人员工作负载排行」图表。
   - **大迭代聚合规则**：从 `所属项目` 提取版本号正则 `/(?:[vV])?(\d+\.\d+(?:\.\d+)*)/`，相同版本号（如 `星火web4.10.0` 与 `星火app4.10.0`）合并为同一大迭代 `V4.10.0`。
   - 必填核心指标：【内建需求】（名称含 `内建需求`）、研发自测（标签含 `研发自测`）、未填计划提测完成时间（含去重开发人员名单与催办复制）、最晚计划提测完成时间。
2. **缺陷报告（`lib/defectParser.js` / `lib/defectReportGenerator.js`）**
   - **端归类规则**：按 `项目名称` 不区分大小写包含 `web` → `Web端`，包含 `app` → `App端`，其余为 `其他端`。
   - **个人 Bug 归属口径**：优先取 `修复人`，为空时回退至 `处理人`，均为空（如确认不处理/已失效）单独归入未指定。
   - 多文件上传支持按 `缺陷编码` 自动去重。
3. **周一早会看板（`public/standup.*` / `lib/standupStore.js`）**
   - **跟进人仅允许从下拉多选框选择**（不可自由输入），选项固定为 `全员` + `data/members.json` 成员，支持按姓名/职位实时搜索。
   - **复制早会纪要规则**：个人负责人前加 `@`（如 `@刘建菊 @谭义`），**`全员` 不加 `@`**。
4. **系统设置（`public/settings.*` / `lib/memberStore.js` / `lib/categoryStore.js`）**
   - 人员管理：姓名必填且不可与已有成员或内置项 `全员` 重复；职位可选，修改/删除职位时必须同步级联更新 `data/members.json`。
   - 板块管理：支持新增、修改名称/图标/配色与删除；**如果板块已被任意一期早会引用，必须禁止删除**。
   - 早会编辑页底部仅保留单个「`+ 新增板块`」按钮，新增后由用户自行选择板块类型。

## 5. 开发与验证注意事项

- **模板字符串转义坑**：`lib/reportGenerator.js` 和 `lib/defectReportGenerator.js` 通过 JS 模板字符串拼接生成 HTML 内联 `<script>`，脚本内的换行符必须写成 `\\n`（否则会生成非法多行单引号字符串）。
- **改动后必做校验**：
  - 使用 `new vm.Script(code)` 校验修改过的前后端 JS 及**生成后的 HTML 内联 `<script>`** 语法。
  - 启动服务测试时请指定独立端口（如 `PORT=3460 node server.js`），避免与用户正在运行的 `3000` 端口冲突，并在测试后清理临时创建的记录/文件，**切勿清空或覆盖用户的 `data/*.json`**。
- **顶部导航同步**：如果新增顶层页面，需同步更新 `public/index.html`、`public/standup.html`、`public/members.html` 三个页面的 `.module-nav`。
