import * as XLSX from "xlsx";

export interface ParsedBudgetRow {
  period: string;
  department: string;
  category: string;
  project?: string;
  amount: number;
  version: string;
}

// 表头兼容：中文优先，英文兜底
const HEADER_ALIASES: Record<keyof ParsedBudgetRow, string[]> = {
  period: ["期间", "年度", "period", "year"],
  department: ["部门", "department", "dept"],
  category: ["预算科目", "科目", "category", "account"],
  project: ["项目", "project"],
  amount: ["预算金额", "金额", "amount", "budget"],
  version: ["版本", "version"],
};

function pick(row: Record<string, unknown>, aliases: string[]): unknown {
  for (const a of aliases) {
    for (const k of Object.keys(row)) {
      if (k.trim().toLowerCase() === a.toLowerCase()) return row[k];
    }
  }
  return undefined;
}

/**
 * 解析 Excel 预算表。期望列：期间 / 部门 / 预算科目 / 项目(可选) / 预算金额 / 版本(可选)。
 * 返回解析成功的行 + 被跳过行的原因。
 */
export function parseBudgetWorkbook(buffer: Buffer): {
  rows: ParsedBudgetRow[];
  skipped: { row: number; reason: string }[];
} {
  const wb = XLSX.read(buffer, { type: "buffer" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

  const rows: ParsedBudgetRow[] = [];
  const skipped: { row: number; reason: string }[] = [];

  raw.forEach((r, i) => {
    const rowNum = i + 2; // 含表头
    const period = String(pick(r, HEADER_ALIASES.period) ?? "").trim();
    const department = String(pick(r, HEADER_ALIASES.department) ?? "").trim();
    const category = String(pick(r, HEADER_ALIASES.category) ?? "").trim();
    const project = String(pick(r, HEADER_ALIASES.project) ?? "").trim() || undefined;
    const version = String(pick(r, HEADER_ALIASES.version) ?? "").trim() || "v1";
    const amountRaw = pick(r, HEADER_ALIASES.amount);
    const amount = Number(String(amountRaw).replace(/[,，\s]/g, ""));

    if (!period || !department || !category) {
      skipped.push({ row: rowNum, reason: "缺少 期间/部门/科目" });
      return;
    }
    if (!Number.isFinite(amount)) {
      skipped.push({ row: rowNum, reason: `金额无法解析: ${String(amountRaw)}` });
      return;
    }
    rows.push({ period, department, category, project, amount, version });
  });

  return { rows, skipped };
}
