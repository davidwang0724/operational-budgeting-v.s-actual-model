import { Router } from "express";
import multer from "multer";
import { prisma, log } from "./db.js";
import { buildDashboard, evaluateAlertFor, Dims } from "./budgetEngine.js";
import { parseBudgetWorkbook } from "./excel.js";
import { wecom } from "./wecom/client.js";
import { login, requireAuth, requireRole, AuthedRequest, hashPassword } from "./auth.js";

const upload = multer({ storage: multer.memoryStorage() });
export const router = Router();

const dimsOf = (b: Record<string, unknown>): Dims => ({
  period: String(b.period),
  department: String(b.department),
  segment: String(b.segment),
  project: String(b.project),
  category: String(b.category),
});

// ============ 登录 ============
router.post("/auth/login", async (req, res) => {
  const { username, password } = req.body;
  const result = await login(username, password);
  if (!result) return res.status(401).json({ error: "用户名或密码错误" });
  res.json(result);
});

router.get("/auth/me", requireAuth, (req: AuthedRequest, res) => res.json(req.user));

// ============ 基础数据（下拉选项）============
// 读取：所有登录用户可读；增删：仅 admin
router.get("/departments", requireAuth, async (_req, res) =>
  res.json(await prisma.department.findMany({ where: { active: true }, orderBy: { name: "asc" } }))
);
router.get("/segments", requireAuth, async (_req, res) =>
  res.json(await prisma.segment.findMany({ where: { active: true }, orderBy: { name: "asc" } }))
);
// 项目：可按板块过滤，联动下拉用
router.get("/projects", requireAuth, async (req, res) => {
  const where: Record<string, unknown> = { active: true };
  if (req.query.segment) {
    const seg = await prisma.segment.findUnique({ where: { name: String(req.query.segment) } });
    where.segmentId = seg?.id ?? -1;
  }
  const projects = await prisma.project.findMany({ where, include: { segment: true }, orderBy: { name: "asc" } });
  res.json(projects.map((p) => ({ id: p.id, name: p.name, segment: p.segment.name })));
});
router.get("/categories", requireAuth, async (_req, res) =>
  res.json(await prisma.category.findMany({ where: { active: true }, orderBy: { name: "asc" } }))
);

router.post("/departments", requireAuth, requireRole("admin"), async (req, res) => {
  res.json(await prisma.department.create({ data: { name: String(req.body.name).trim() } }));
});
router.post("/segments", requireAuth, requireRole("admin"), async (req, res) => {
  res.json(await prisma.segment.create({ data: { name: String(req.body.name).trim() } }));
});
router.post("/projects", requireAuth, requireRole("admin"), async (req, res) => {
  const { name, segment } = req.body;
  const seg = await prisma.segment.findUnique({ where: { name: String(segment) } });
  if (!seg) return res.status(400).json({ error: "板块不存在" });
  res.json(await prisma.project.create({ data: { name: String(name).trim(), segmentId: seg.id } }));
});
router.post("/categories", requireAuth, requireRole("admin"), async (req, res) => {
  res.json(await prisma.category.create({ data: { name: String(req.body.name).trim() } }));
});

// 停用（软删除，保留历史数据引用）
for (const kind of ["departments", "segments", "projects", "categories"] as const) {
  router.delete(`/${kind}/:id`, requireAuth, requireRole("admin"), async (req, res) => {
    const id = Number(req.params.id);
    const model = { departments: prisma.department, segments: prisma.segment, projects: prisma.project, categories: prisma.category }[kind];
    await (model as any).update({ where: { id }, data: { active: false } });
    res.json({ ok: true });
  });
}

// ============ 看板 ============
router.get("/dashboard", requireAuth, async (req, res) => {
  const rows = await buildDashboard(pickFilter(req.query));
  const summary = {
    over: rows.filter((r) => r.alert === "over").length,
    offBudget: rows.filter((r) => r.alert === "off_budget").length,
    near: rows.filter((r) => r.alert === "near").length,
    totalBudget: rows.reduce((s, r) => s + r.budget, 0),
    totalPosted: rows.reduce((s, r) => s + r.posted, 0),
  };
  res.json({ rows, summary });
});

router.get("/periods", requireAuth, async (_req, res) => {
  const b = await prisma.budgetLine.findMany({ select: { period: true }, distinct: ["period"] });
  const a = await prisma.actualEntry.findMany({ select: { period: true }, distinct: ["period"] });
  res.json([...new Set([...b, ...a].map((x) => x.period))].sort().reverse());
});

// ============ 预算 ============
router.get("/budget", requireAuth, async (req, res) => {
  res.json(await prisma.budgetLine.findMany({ where: pickFilter(req.query), orderBy: { id: "desc" } }));
});

router.post("/budget", requireAuth, requireRole("admin", "editor"), async (req: AuthedRequest, res) => {
  const d = dimsOf(req.body);
  const { amount, version } = req.body;
  if (!d.period || !d.department || !d.segment || !d.project || !d.category || amount == null)
    return res.status(400).json({ error: "期间/部门/板块/项目/科目/金额 必填" });
  const line = await prisma.budgetLine.create({ data: { ...d, amount: Number(amount), version: version || "v1" } });
  await log(req.user?.username, "budget.create", JSON.stringify(line));
  res.json(line);
});

router.delete("/budget/:id", requireAuth, requireRole("admin", "editor"), async (req, res) => {
  await prisma.budgetLine.delete({ where: { id: Number(req.params.id) } });
  res.json({ ok: true });
});

router.post("/budget/import", requireAuth, requireRole("admin", "editor"), upload.single("file"), async (req: AuthedRequest, res) => {
  if (!req.file) return res.status(400).json({ error: "未收到文件（字段名 file）" });
  const { rows, skipped } = parseBudgetWorkbook(req.file.buffer);
  if (rows.length) await prisma.budgetLine.createMany({ data: rows });
  await log(req.user?.username, "budget.import", `imported=${rows.length} skipped=${skipped.length}`);
  res.json({ imported: rows.length, skipped });
});

// ============ 实际发生额 ============
router.get("/actuals", requireAuth, async (req, res) => {
  const where = pickFilter(req.query);
  if (req.query.status) where.status = String(req.query.status);
  res.json(await prisma.actualEntry.findMany({ where, orderBy: { id: "desc" } }));
});

router.post("/actuals", requireAuth, requireRole("admin", "editor"), async (req: AuthedRequest, res) => {
  const d = dimsOf(req.body);
  const { amount, applicant, note, status } = req.body;
  if (!d.period || !d.department || !d.segment || !d.project || !d.category || amount == null)
    return res.status(400).json({ error: "期间/部门/板块/项目/科目/金额 必填" });
  const entry = await prisma.actualEntry.create({
    data: {
      ...d,
      amount: Number(amount),
      applicant: applicant || req.user?.displayName || null,
      note: note || null,
      status: status === "pending" ? "pending" : "posted",
      source: "manual",
    },
  });
  await log(req.user?.username, "actual.create", JSON.stringify(entry));
  const alert = entry.status === "posted" ? await maybeAlert(entry) : null;
  res.json({ entry, alert });
});

// 确认「待确认」记录入账（可修正科目/项目/金额）—— 「选择维护进预算」
router.patch("/actuals/:id", requireAuth, requireRole("admin", "editor"), async (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const { segment, project, category, amount, status } = req.body;
  const entry = await prisma.actualEntry.update({
    where: { id },
    data: {
      ...(segment != null ? { segment } : {}),
      ...(project != null ? { project } : {}),
      ...(category != null ? { category } : {}),
      ...(amount != null ? { amount: Number(amount) } : {}),
      ...(status != null ? { status } : {}),
    },
  });
  await log(req.user?.username, "actual.update", JSON.stringify(entry));
  const alert = entry.status === "posted" ? await maybeAlert(entry) : null;
  res.json({ entry, alert });
});

router.delete("/actuals/:id", requireAuth, requireRole("admin", "editor"), async (req, res) => {
  await prisma.actualEntry.delete({ where: { id: Number(req.params.id) } });
  res.json({ ok: true });
});

// ============ 科目映射 ============
router.get("/category-map", requireAuth, async (_req, res) => res.json(await prisma.categoryMap.findMany()));
router.post("/category-map", requireAuth, requireRole("admin"), async (req, res) => {
  const { wecomCategory, category } = req.body;
  res.json(
    await prisma.categoryMap.upsert({
      where: { wecomCategory },
      update: { category },
      create: { wecomCategory, category },
    })
  );
});

// ============ 企业微信桩（第3阶段）============
router.post("/wecom/callback", async (req, res) => {
  const detail = await wecom.getApprovalDetail(req.body?.spNo ?? "demo");
  if (detail) {
    const mapped = await prisma.categoryMap.findUnique({ where: { wecomCategory: detail.wecomCategory } });
    await prisma.actualEntry.create({
      data: {
        period: detail.period,
        department: detail.department,
        segment: detail.segment,
        project: detail.project,
        category: mapped?.category ?? detail.wecomCategory,
        amount: detail.amount,
        applicant: detail.applicant,
        spNo: detail.spNo,
        source: "wecom",
        status: "pending",
        note: mapped ? undefined : "未匹配到预算科目，请人工确认",
      },
    });
    await log("wecom", "wecom.callback", `sp_no=${detail.spNo}`);
  }
  res.json({ ok: true });
});

router.get("/wecom/status", (_req, res) => res.json(wecom.status()));

// ---------- helpers ----------
function pickFilter(q: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of ["period", "department", "segment", "project", "category"]) {
    if (q[k]) out[k] = String(q[k]);
  }
  return out;
}

async function maybeAlert(entry: Dims & { applicant: string | null }) {
  const alert = await evaluateAlertFor(entry);
  if (alert) await wecom.sendAlert(entry.applicant ?? "预算负责人", alert.message);
  return alert;
}

// 供 seed / 首次启动创建管理员
export { hashPassword };
