# 预算 vs 实际 追踪系统（含企业微信对接预留）

一个「预算 vs 实际发生额」追踪系统。业务人员登录后按 **部门 / 板块 / 项目 / 科目** 下拉填报预算与实际发生额，看板实时对比预算执行率，并对 **超预算 / 预算外支出 / 接近阈值** 自动预警。后续接入 **企业微信**（登录免登、报销审批自动流入、消息预警），对接层已预留接口。

## 维度模型

一条预算/实际 = **期间 + 部门 + 板块 + 项目 + 科目 → 金额**。板块下挂项目（层级），填报时选板块 → 项目下拉自动过滤为该板块下的项目。基础数据（部门/板块/项目/科目）由管理员在「基础数据」页维护，业务人员只需下拉选择。

## 角色

| 角色 | 能做什么 | 演示账号 |
|---|---|---|
| admin 管理员 | 全部 + 维护基础数据（部门/板块/项目/科目） | `admin / admin123` |
| editor 填报 | 看板 + 填预算 + 录实际/确认报销 | `editor / editor123` |
| viewer 只读 | 只看看板 | `viewer / viewer123` |

## 目录结构

```
docker-compose.yml      一键起 PostgreSQL
server/                 后端 (Node + TypeScript + Express + Prisma + PostgreSQL)
  prisma/schema.prisma  数据模型：用户/基础数据/预算/实际/科目映射/审计
  prisma/seed.ts        示例数据 + 演示账号
  src/
    auth.ts             登录 / JWT / 角色鉴权
    budgetEngine.ts     预算 vs 实际计算 + 预警引擎（核心）
    excel.ts            Excel 预算导入解析
    routes.ts           REST API（登录 / 基础数据 / 预算 / 实际 / 看板 / 企微回调）
    wecom/              企业微信对接层（第3阶段，现为桩）
web/                    前端 (React + Vite + TypeScript)
  src/components/
    Login / Dashboard / BudgetEntry / Actuals / Admin / DimensionPicker
```

## 快速开始

```bash
# 0) 起数据库（需要 Docker；已有 Postgres 可跳过，改 server/.env 的 DATABASE_URL 即可）
docker compose up -d

# 1) 后端
cd server
cp .env.example .env        # 按需改 DATABASE_URL / JWT_SECRET
npm install
npm run db:setup            # 建表 + 灌示例数据与演示账号
npm run dev                 # http://localhost:3001

# 2) 前端（另开终端）
cd web
npm install
npm run dev                 # http://localhost:5173
```

打开 http://localhost:5173，用上面的演示账号登录。

## 三阶段路线图

1. **✅ 独立 Web 预算系统（本仓库当前内容）** —— 账号登录 + 角色、部门/板块/项目/科目维度、业务下拉填报、Excel 导入、看板对比、四级预警。
2. **企业微信登录 + 消息预警** —— OAuth 网页授权免登录；超预算通过应用消息推送。见 `server/src/wecom/README.md`。
3. **报销审批自动流入** —— 配置审批回调，报销单通过后自动生成「待确认」实际记录（含报销时选的板块/项目），财务在「实际/报销」页确认科目后入账并触发预警。

## 生产部署要点

- **数据库**：`docker-compose.yml` 已提供 Postgres；生产改 `DATABASE_URL` 指向托管库即可。
- **密钥**：务必改 `JWT_SECRET` 为长随机串。
- **改密码**：演示账号仅供开发，上线前在库里替换或加「用户管理」页。
- **企业微信回调**：后端需公网可达（HTTPS），把回调地址填到企微审批应用后台。
