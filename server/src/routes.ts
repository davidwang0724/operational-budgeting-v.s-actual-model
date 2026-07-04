import { Router } from "express";
import multer from "multer";
import { prisma, log } from "./db.js";
import { buildDashboard, evaluateAlertFor } from "./budgetEngine.js";
import { parseBudgetWorkbook } from "./excel.js";
import { wecom } from "./wecom/client.js";

const upload = multer({ storage: multer.memoryStorage() });
export const router = Router();

// ---------- 看板 ----------
router.get("/dashboard", async (req, res) => {
  const period = req.query.period ? String(req.query.period) : undefined;
  const rows = await buildDashboard(period);
  const summary = {
    over: rows.filter((r) => r.alert === "over").length,
    offBudget: rows.filter((r) => r.alert === "off_budget").length,
    near: rows.filter((r) => r.alert === "near").length,
    totalBudget: rows.reduce((s, r) => s + r.budget, 0),
    totalPosted: rows.reduce((s, r) => s + r.posted, 0),
  };
  res.json({ rows, summary });
});

router.get("/periods", async (_req, res) => {
  const b = await prisma.budgetLine.findMany({ select: { period: true }, distinct: ["period"] });
  const a = await prisma.actualEntry.findMany({ select: { period: true }, distinct: ["period"] });
  const periods = [...new Set([...b, ...a].map((x) => x.period))].sort().reverse();
  res.json(periods);
});

// ---------- 预算 ----------
router.get("/budget", async (req, res) => {
  const period = req.query.period ? String(req.query.period) : undefined;
  res.json(await prisma.budgetLine.findMany({ where: period ? { period } : {}, orderBy: { id: "desc" } }));
});

router.post("/budget", async (req, res) => {
  const { period, department, category, project, amount, version } = req.body;
  if (!period || !department || !category || amount == null)
    return res.status(400).json({ error: "period/department/category/amount 必填" });
  const line = await prisma.budgetLine.create({
    data: { period, department, category, project: project || null, amount: Number(amount), version: version || "v1" },
  });
  await log("budget.create", JSON.stringify(line));
  res.json(line);
});

router.delete("/budget/:id", async (req, res) => {
  await prisma.budgetLine.delete({ where: { id: Number(req.params.id) } });
  res.json({ ok: true });
});

// Excel 导入预算
router.post("/budget/import", upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "未收到文件（字段名 file）" });
  const { rows, skipped } = parseBudgetWorkbook(req.file.buffer);
  if (rows.length) {
    await prisma.budgetLine.createMany({
      data: rows.map((r) => ({ ...r, project: r.project ?? null })),
    });
  }
  await log("budget.import", `imported=${rows.length} skipped=${skipped.length}`);
  res.json({ imported: rows.length, skipped });
});

// ---------- 实际发生额 ----------
router.get("/actuals", async (req, res) => {
  const where: Record<string, string> = {};
  if (req.query.period) where.period = String(req.query.period);
  if (req.query.status) where.status = String(req.query.status);
  res.json(await prisma.actualEntry.findMany({ where, orderBy: { id: "desc" } }));
});

router.post("/actuals", async (req, res) => {
  const { period, department, category, amount, applicant, note, status } = req.body;
  if (!period || !department || !category || amount == null)
    return res.status(400).json({ error: "period/department/category/amount 必填" });
  const entry = await prisma.actualEntry.create({
    data: {
      period,
      department,
      category,
      amount: Number(amount),
      applicant: applicant || null,
      note: note || null,
      status: status === "pending" ? "pending" : "posted",
      source: "manual",
    },
  });
  await log("actual.create", JSON.stringify(entry));
  const alert = entry.status === "posted" ? await maybeAlert(entry) : null;
  res.json({ entry, alert });
});

// 确认「待确认」记录入账（可同时修正科目/金额）—— 这就是「选择维护进预算」的动作
router.patch("/actuals/:id", async (req, res) => {
  const id = Number(req.params.id);
  const { category, amount, status } = req.body;
  const entry = await prisma.actualEntry.update({
    where: { id },
    data: {
      ...(category != null ? { category } : {}),
      ...(amount != null ? { amount: Number(amount) } : {}),
      ...(status != null ? { status } : {}),
    },
  });
  await log("actual.update", JSON.stringify(entry));
  const alert = entry.status === "posted" ? await maybeAlert(entry) : null;
  res.json({ entry, alert });
});

router.delete("/actuals/:id", async (req, res) => {
  await prisma.actualEntry.delete({ where: { id: Number(req.params.id) } });
  res.json({ ok: true });
});

// ---------- 科目映射（企业微信费用类别 ↔ 预算科目）----------
router.get("/category-map", async (_req, res) => res.json(await prisma.categoryMap.findMany()));
router.post("/category-map", async (req, res) => {
  const { wecomCategory, category } = req.body;
  const m = await prisma.categoryMap.upsert({
    where: { wecomCategory },
    update: { category },
    create: { wecomCategory, category },
  });
  res.json(m);
});

// ---------- 企业微信桩（第二/三阶段）----------
// 报销审批回调入口：真实接入见 wecom/README.md。当前示范：把审批单转成「待确认」实际发生记录。
router.post("/wecom/callback", async (req, res) => {
  const detail = await wecom.getApprovalDetail(req.body?.spNo ?? "demo");
  if (detail) {
    const mapped = await prisma.categoryMap.findUnique({ where: { wecomCategory: detail.wecomCategory } });
    await prisma.actualEntry.create({
      data: {
        period: detail.period,
        department: detail.department,
        category: mapped?.category ?? detail.wecomCategory, // 无映射则原样落，看板会标为预算外
        amount: detail.amount,
        applicant: detail.applicant,
        spNo: detail.spNo,
        source: "wecom",
        status: "pending", // 进来先待确认，财务确认后入账
        note: mapped ? undefined : "未匹配到预算科目，请人工确认",
      },
    });
    await log("wecom.callback", `sp_no=${detail.spNo}`);
  }
  res.json({ ok: true });
});

router.get("/wecom/status", (_req, res) => res.json(wecom.status()));

async function maybeAlert(entry: { period: string; department: string; category: string; applicant: string | null }) {
  const alert = await evaluateAlertFor(entry.period, entry.department, entry.category);
  if (alert) {
    // 第二阶段：wecom.sendAlert(...) 把预警推到企业微信。当前仅记录并回传给前端。
    await wecom.sendAlert(entry.applicant ?? "预算负责人", alert.message);
  }
  return alert;
}
