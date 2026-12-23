# 东大英语期末词汇冲刺 · 新通用大学英语 1

面向东北大学大一英语期末考试（《新通用大学英语 1 综合教程（第二版）》，Unit 1–10）的个人专属 PWA 词汇复习与模拟考试网站。

## 核心特性
- **严格教材词库**：完整收录全书 Unit 1–10 `Glossary for Reading` + `Glossary for Listening` 全部单词与词组（排除 Proper Names），与业务逻辑解耦存储于 `src/data/vocab/units/unit01.json` – `unit10.json`，随时可自行修改或增补。
- **主动回忆单词学习**：先遮挡释义思考再揭示解析，涵盖英美音标、浏览器语音合成发音、教材重点义项、常见搭配、词根词缀/实用记忆法、词形变化、易混词辨析与双语例句。
- **8 种客观测试 + 综合随机测试**：英译中选择/输入、中译英选择/拼写、语境词汇、固定搭配、词性词形、近义易混辨析、综合随机，支持拼写容错与输入题手动复核。
- **考前短期智能复习系统**：五级掌握度（未学习 → 学习中 → 薄弱 → 基本掌握 → 熟练掌握），杜绝单次答对即判掌握，按距考试天数自动压缩间隔复习周期。
- **期末全真模拟考试**：20 题 / 满分 20 分 / 限时 10 分钟，交卷前无答案提示，支持提前交卷与时间到自动交卷（界面明确标注为语境词汇模拟训练题）。
- **错词本 & 真实学习统计**：自动收录错词与错因历史，100% 真实记录每日趋势、各单元与各题型正确率、薄弱词排行与历次模考成绩。
- **iPhone PWA & 离线使用**：支持 Safari「添加到主屏幕」与 Service Worker 离线缓存，学习进度保存在本地 LocalStorage 并支持一键 JSON 导出备份与导入恢复。

## 本地运行与构建
```bash
npm install
npm run dev       # 本地开发预览（支持 --host 让同一 Wi-Fi 下的 iPhone 访问）
npm run build     # 生成 dist/ 生产静态包（含 PWA Service Worker）
npm run preview   # 本地预览生产构建
```

## iPhone 访问与部署方案
### 方案 A：免费静态托管（推荐，随时随地用 iPhone 打开并离线使用）
将项目部署到任一免费静态托管平台（无需服务器、无需付费）：
- **Cloudflare Pages / Vercel / Netlify**：直接拖拽 `dist/` 文件夹或关联 GitHub 仓库即可获得 HTTPS 网址。
- 在 iPhone Safari 打开该 HTTPS 网址 → 点击底部分享按钮 → **「添加到主屏幕」** → 首次加载后即可离线使用。

### 方案 B：局域网即时访问（同一 Wi-Fi 下 iPhone 直接打开）
在 Windows 电脑终端执行：
```bash
npm run preview -- --host
```
终端会显示 `Network: http://192.168.x.x:4173`，用 iPhone Safari 打开该地址即可使用（注意：iOS Safari 仅在 HTTPS 环境下启用完整 Service Worker 离线缓存，因此长期离线使用推荐方案 A）。

## 词库维护说明
所有教材词条按主单元保存在 `src/data/vocab/units/unit01.json` 至 `unit10.json` 中，修改任一词条后重新运行 `npm run build` 即可生效，且原有本地学习进度按稳定的 `id` 自动保留。
