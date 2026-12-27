# 研发状态

- 2026-12-27，已处理规范 SHA 7f7b31cdf5682cd18b73e49635946b1a392bcdf7，首次同步仅新增 AGENTS.md 与 docs 四份规范。main 基线 c7fb99e9e03ead68a04c5b125850851efc06cdc9。Git HTTPS 连接超时，使用官方 API 与归档校验两棵 Git 树及提交 SHA，浅历史。
- Phase 0 已完成静态审计与线上只读元数据核验。Phase 1 验收目标为折叠时搜索全库、区分同名路径、定位展开并高亮、随时收起、隐藏前可取消。改动范围为 app/scenes、导航、样式与测试。无需迁移。

## 运行和差距
- Next.js 15 App Router、React 19、严格 TypeScript。配置 .env.local 中的 Supabase URL 和公开键，npm install 后 npm run dev。原仓库无锁文件、ESLint 配置和测试，OpenNext/Wrangler 随 latest 漂移。GitHub Actions 在 main 推送或手动触发后用 Node 22、tsc、OpenNext 和 Wrangler 构建部署。缺配置会用占位符构建，需排查与 Workers Builds 重复发布。
- / 已重定向 /scenes。SceneBrowser 已有树、个人别名和布局、路线模板复制和每日快照。缺检索、定位高亮、根节点新增子项和移动、隐藏确认。/capture 和 /review 仍显示总览，采集路径未统一应用个人布局。/scenes/[id] 用 cards 和浏览器朗读，缺独立句子复用和服务端 TTS。/login 保留邮箱认证，middleware 已尝试匿名登录，失败仍转登录。清除 Cookie 会失去访客身份，不能直接关闭 RLS。写入走 Server Actions，无独立 AI 或 TTS API。README 对匿名访问、场景和路线描述滞后。
- 已核对 public 15 表均开启 RLS。profiles 关联身份，scene_nodes 自关联，scene_node_labels、scene_node_layout 叠加个人名称、父级、排序和隐藏。scene_profiles 经 scene_profile_items 引用节点，daily_scene_routes 按用户日期唯一，daily_scene_route_items 保存快照。cards 仅指向单个节点，关联 card_tags、card_variants、review_logs、capture_events、reminders，另有 import_batches。已有父级、个人布局、路线顺序、卡片到期索引。库内五份迁移缺少个人布局、别名和路线模板建表步骤，不能据此重建完整环境。
- 后续先在隔离库补齐缺失 DDL 并验证跨用户隔离。复用现有路线表，复制和排序改为事务。增量新增 phrases、scene_phrases 和 stuck_records，按用户保留原卡片 ID 映射，核对数量后再切换读取。保留旧表以便回退。禁止重跑线上初始化。上线前补限流、备份恢复和移动端验收。
