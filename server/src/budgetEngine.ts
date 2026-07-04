import { prisma } from "./db.js";

// 预警阈值：执行率达到此比例即提示「接近预算」
export const NEAR_THRESHOLD = 0.8;

export type AlertLevel = "ok" | "near" | "over" | "off_budget";

// 维度：期间 + 部门 + 板块 + 项目 + 科目
export interface Dims {
  period: string;
  department: string;
  segment: string;
  project: string;
  category: string;
}

export interface DashboardRow extends Dims {
  budget: number; // 预算金额
  posted: number; // 已入账实际
  inTransit: number; // 在途（待确认）金额
  remaining: number; // 剩余可用 = 预算 - 已入账 - 在途
  executionRate: number; // 执行率 = 已入账 / 预算
  alert: AlertLevel;
  message: string;
}

const key = (d: Dims) => [d.period, d.department, d.segment, d.project, d.category].join("||");

/**
 * 核心：把「预算行」与「实际发生额」按 期间+部门+板块+项目+科目 对齐，
 * 计算执行率、剩余可用，并判定预警等级。
 */
export async function buildDashboard(filter: Partial<Dims> = {}): Promise<DashboardRow[]> {
  const where = clean(filter);
  const [budgets, actuals] = await Promise.all([
    prisma.budgetLine.findMany({ where }),
    prisma.actualEntry.findMany({ where }),
  ]);

  const postedByKey = new Map<string, number>();
  const inTransitByKey = new Map<string, number>();
  for (const a of actuals) {
    const k = key(a);
    const bucket = a.status === "posted" ? postedByKey : inTransitByKey;
    bucket.set(k, (bucket.get(k) ?? 0) + a.amount);
  }

  const rows: DashboardRow[] = [];
  const seen = new Set<string>();

  for (const b of budgets) {
    const k = key(b);
    seen.add(k);
    rows.push(makeRow(b, b.amount, postedByKey.get(k) ?? 0, inTransitByKey.get(k) ?? 0));
  }

  // 有实际发生但没有预算行 → 预算外支出
  for (const a of actuals) {
    const k = key(a);
    if (seen.has(k)) continue;
    seen.add(k);
    rows.push(makeRow(a, 0, postedByKey.get(k) ?? 0, inTransitByKey.get(k) ?? 0));
  }

  rows.sort((x, y) => rank(y.alert) - rank(x.alert) || y.posted - x.posted);
  return rows;
}

function makeRow(d: Dims, budget: number, posted: number, inTransit: number): DashboardRow {
  const remaining = budget - posted - inTransit;
  const executionRate = budget > 0 ? posted / budget : 0;

  let alert: AlertLevel = "ok";
  let message = "";
  if (budget === 0 && posted + inTransit > 0) {
    alert = "off_budget";
    message = "预算外支出：无对应预算行";
  } else if (posted > budget) {
    alert = "over";
    message = `超预算 ${fmt(posted - budget)}（执行率 ${(executionRate * 100).toFixed(0)}%）`;
  } else if (executionRate >= NEAR_THRESHOLD) {
    alert = "near";
    message = `接近预算，执行率 ${(executionRate * 100).toFixed(0)}%`;
  }

  return {
    period: d.period,
    department: d.department,
    segment: d.segment,
    project: d.project,
    category: d.category,
    budget,
    posted,
    inTransit,
    remaining,
    executionRate,
    alert,
    message,
  };
}

const rank = (a: AlertLevel) => ({ over: 3, off_budget: 2, near: 1, ok: 0 }[a]);
const fmt = (n: number) => n.toLocaleString("zh-CN", { maximumFractionDigits: 2 });

function clean(f: Partial<Dims>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of ["period", "department", "segment", "project", "category"] as const) {
    if (f[k]) out[k] = f[k] as string;
  }
  return out;
}

/** 单条实际入账后的预警判定，供录入/确认接口调用。 */
export async function evaluateAlertFor(d: Dims): Promise<{ alert: AlertLevel; message: string } | null> {
  const rows = await buildDashboard(d);
  const row = rows.find(
    (r) => r.department === d.department && r.segment === d.segment && r.project === d.project && r.category === d.category
  );
  if (!row || row.alert === "ok") return null;
  return { alert: row.alert, message: row.message };
}
