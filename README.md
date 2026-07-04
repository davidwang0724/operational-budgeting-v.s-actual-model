# 预算 vs 实际 追踪系统（含企业微信对接预留）

一个「预算 vs 实际发生额」追踪系统。第一阶段是**独立 Web 应用**：导入 Excel 预算、录入/确认实际发生额、看板对比预算执行率，并对**超预算 / 预算外支出 / 接近阈值**自动预警。第二、三阶段接入**企业微信**（登录、报销审批自动流入、消息预警），对接层已预留接口。

## 目录结构

```
server/                 后端 (Node + TypeScript + Express + Prisma)
  prisma/schema.prisma  数据模型：预算行 / 实际发生 / 科目映射 / 审计
  prisma/seed.ts        示例数据
  src/
    index.ts            Express 入口
    db.ts               Prisma client
    budgetEngine.ts     预算 vs 实际计算 + 预警引擎（核心）
    excel.ts            Excel 预算导入解析
    routes.ts           REST API
    wecom/              企业微信对接层（第二/三阶段，现为桩）
      client.ts         access_token / 发消息 / 拉审批详情 接口占位
      README.md         接入步骤与坑
web/                    前端 (React + Vite + TypeScript)
```

## 快速开始

```bash
# 1) 后端
cd server
npm install
npm run db:setup        # 建库 + 灌示例数据 (SQLite)
npm run dev             # http://localhost:3001

# 2) 前端（另开一个终端）
cd web
npm install
npm run dev             # http://localhost:5173
```

打开 http://localhost:5173 即可看到看板。

## 三阶段路线图

1. **✅ 独立 Web 预算系统（本仓库当前内容）** —— 导入 Excel、录/确认实际、看板对比、预警。
2. **企业微信登录 + 消息预警** —— OAuth 网页授权免登录；超预算通过应用消息推送给申请人+预算负责人。见 `server/src/wecom/README.md`。
3. **报销审批自动流入** —— 配置审批回调，报销单通过后自动生成「待确认」实际发生记录，财务确认科目后入账并触发预警。

## 切换到生产数据库 (PostgreSQL)

`server/prisma/schema.prisma` 里把 `datasource db` 的 `provider` 改为 `postgresql`，`url` 指向 `env("DATABASE_URL")`，然后 `npm run db:setup`。
