import { prisma } from "./db.js";

// 预警阈值：执行率达到此比例即提示「接近预算」
export const NEAR_THRESHOLD = 0.8;

export type AlertLevel = "ok" | "near" | "over" | "off_budget";

export interface DashboardRow {
  period: string;
  department: string;
  category: string;
  budget: number; // 预算金额
  posted: number; // 已入账实际
  inTransit: number; // 在途（待确认）金额
  remaining: number; // 剩余可用 = 预算 - 已入账 - 在途
  executionRate: number; // 执行率 = 已入账 / 预算
  alert: AlertLevel;
  message: string;
}

const key = (p: string, d: string, c: string) => `${p}||${d}||${c}`;

/**
 * 核心：把「预算行」与「实际发生额」按 期间+部门+科目 对齐，
 * 计算执行率、剩余可用，并判定预警等级。
 * - over        : 已入账 > 预算（超预算）
 * - near        : 执行率 >= 阈值（接近预算）
 * - off_budget  : 有实际发生但找不到对应预算行（预算外支出）
 */
export async function buildDashboard(period?: string): Promise<DashboardRow[]> {
  const where = period ? { period } : {};
  const [budgets, actuals] = await Promise.all([
    prisma.budgetLine.findMany({ where }),
    prisma.actualEntry.findMany({ where }),
  ]);

  // 汇总实际发生额（区分已入账 / 在途）
  const postedByKey = new Map<string, number>();
  const inTransitByKey = new Map<string, number>();
  for (const a of actuals) {
    const k = key(a.period, a.department, a.category);
    const bucket = a.status === "posted" ? postedByKey : inTransitByKey;
    bucket.set(k, (bucket.get(k) ?? 0) + a.amount);
  }

  const rows: DashboardRow[] = [];
  const seen = new Set<string>();

  // 1) 遍历每条预算行
  for (const b of budgets) {
    const k = key(b.period, b.department, b.category);
    seen.add(k);
    const posted = postedByKey.get(k) ?? 0;
    const inTransit = inTransitByKey.get(k) ?? 0;
    rows.push(makeRow(b.period, b.department, b.category, b.amount, posted, inTransit));
  }

  // 2) 有实际发生但没有预算行 → 预算外支出
  for (const a of actuals) {
    const k = key(a.period, a.department, a.category);
    if (seen.has(k)) continue;
    seen.add(k);
    const posted = postedByKey.get(k) ?? 0;
    const inTransit = inTransitByKey.get(k) ?? 0;
    rows.push(makeRow(a.period, a.department, a.category, 0, posted, inTransit));
  }

  rows.sort((x, y) => rank(y.alert) - rank(x.alert) || y.posted - x.posted);
  return rows;
}

function makeRow(
  period: string,
  department: string,
  category: string,
  budget: number,
  posted: number,
  inTransit: number
): DashboardRow {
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

  return { period, department, category, budget, posted, inTransit, remaining, executionRate, alert, message };
}

const rank = (a: AlertLevel) => ({ over: 3, off_budget: 2, near: 1, ok: 0 }[a]);
const fmt = (n: number) => n.toLocaleString("zh-CN", { maximumFractionDigits: 2 });

/**
 * 单条实际发生额入账后的预警判定，供录入/确认接口调用。
 * 返回需要预警的信息（第二阶段会据此调用企业微信推送）。
 */
export async function evaluateAlertFor(
  period: string,
  department: string,
  category: string
): Promise<{ alert: AlertLevel; message: string } | null> {
  const rows = await buildDashboard(period);
  const row = rows.find((r) => r.department === department && r.category === category);
  if (!row || row.alert === "ok") return null;
  return { alert: row.alert, message: row.message };
}
