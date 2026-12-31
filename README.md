# 黄金闪点·一念万表单填毕式

浏览器扩展：把简历信息整理成 Excel，导入后在网申页面逐条点「填写」按钮自动填表。

轻量、无网络依赖、数据只在本机处理。

## 功能

- **Excel 模板导入**：A 列分组、B 列字段名、C 列值，导出/导入均由本机完成
- **逐条点填**：左字段名右「填写」按钮，点哪条填哪条，不按顺序乱猜
- **中英文字段语义**：除中文 label 外，已覆盖 Employer Name / Job Title / Legal First Name / Institution (Others) / Most & Second Preferred Business / Expertise and Skills / Professional Qualifications 等英文网申常见字段
- **焦点优先**：先点一下目标输入框，再点「填写」→ 直接填入你指的那个框
- **网页内浮层**：浮层可自由拖拽到页面任意位置，点图标开/关
- **安全**：不覆盖已填字段、不自动提交、不上传任何数据

## 安装

1. 下载/克隆本仓库，无需构建
2. Chrome / Edge 打开 `chrome://extensions`（或 `edge://extensions`），右上角开启「开发者模式」
3. 点「加载已解压的扩展程序」，选择仓库根目录
4. 工具栏出现 黄金闪点·一念万表单填毕式 图标即成功

## 使用

### 1. 准备模板

复制 `templates/模板示例.xlsx` 并填充自己的信息：

| A 列（分组） | B 列（字段名） | C 列（值） |
|---|---|---|
| 基本信息 | 姓名 | 张三 |
| 教育背景（本科） | 学校 | 示例大学 |
| 教育背景（硕士） | 结束时间 | 至今（在读） |
| 实习经历 | 岗位 | 行业研究实习生 |
| 英语能力 | 英语类型 | 雅思 |

- 多段经历（如本科+硕士、两段实习）：**复制整个分组行**，把分组名改成「教育背景（本科）」「教育背景（硕士）」「实习经历2」等即可
- 字段名尽量与网申表单的称呼一致（姓名、手机、毕业学校、学院、专业、学历、开始时间、结束时间、公司、岗位、证明人……）
- 「学校」与「学院」建议拆成两个字段（毕业学校填校名，学院填学院全称）
- 英文网申：字段名直接用页面英文 label（如 Employer Name / Job Title / Expertise and Skills）；分组可以叫「英文-基本信息」「英文-实习一」。radio/select 的值必须和页面选项文字完全一致；checkbox 组暂不支持，需手动勾选
- 页面若是自定义日期 picker（readonly + 日历图标），插件只能写 value，可能不触发组件；填不进去就手动点日期

### 2. 导入与填写

1. 打开网申页面，点工具栏图标 → 网页右上角弹出浮层
2. 首次使用：点浮层右上角「导入」→ 选你的 Excel
3. 展开对应分组 → 点条目右侧「填写」：自动匹配页面字段填入
4. **想填特定位置**：先点一下页面里的目标输入框，再点「填写」→ 填到那个框
5. 再点一次图标关闭浮层

### 填写前后可以搭配的工具

- **填写前**　如果用[全知领域知识库](https://github.com/DAweiD1/OmniRealm)保存经历，从「工作与实习 → 求职材料」选出确认过的条目，手动填入 Excel。知识库与插件之间不会自动同步。
- **投递后**　可另用 [mail-skill](https://github.com/DAweiD1/mail-skill) 检索笔试和面试通知，再用 [apple-calendar-skill](https://github.com/DAweiD1/apple-calendar-skill) 核对时间并写入日历。邮箱和日历权限由各自工具管理。

## 隐私

- 所有数据保存在浏览器本地（`chrome.storage.local`），不经过任何服务器
- 插件不读取、不发送简历之外的页面内容
- **请勿把含个人信息的模板提交到 GitHub** —— 仓库内只保留空模板

## 开发

```
node verify_lite.js   # 字段匹配逻辑自检
```

| 文件 | 作用 |
|---|---|
| `manifest.json` | 扩展配置（权限、注入清单） |
| `helpers.js` | 字段匹配：语义表、标签提取、值校验 |
| `content.js` | 页面扫描、浮层、点填逻辑 |
| `popup.html/js/css` | 工具栏弹窗（导入入口） |
| `xlsx.full.min.js` | Excel 解析（SheetJS，仅本机解析） |
| `verify_lite.js` | 字段匹配逻辑自检脚本 |
| `icons/` | 工具栏扩展图标 |
| `templates/模板示例.xlsx` | 空白模板结构 |

为其他 Agent（Hermes / Claude Code / Codex / OpenCode）准备的协作规范见 `AGENTS.md`。

## 许可

MIT License。

本项目代码中使用的 SheetJS（`xlsx.full.min.js`）遵循其自身许可（Apache-2.0 / MIT 二选一分发）。