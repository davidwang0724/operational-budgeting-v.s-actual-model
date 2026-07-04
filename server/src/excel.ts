import * as XLSX from "xlsx";

export interface ParsedBudgetRow {
  period: string;
  department: string;
  segment: string;
  project: string;
  category: string;
  amount: number;
  version: string;
}

// 表头兼容：中文优先，英文兜底
const HEADER_ALIASES: Record<string, string[]> = {
  period: ["期间", "年度", "period", "year"],
  department: ["部门", "department", "dept"],
  segment: ["板块", "segment", "bu"],
  project: ["项目", "project"],
  category: ["预算科目", "科目", "category", "account"],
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
 * 解析 Excel 预算表。期望列：期间 / 部门 / 板块 / 项目 / 预算科目 / 预算金额 / 版本(可选)。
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
    const get = (f: string) => String(pick(r, HEADER_ALIASES[f]) ?? "").trim();
    const period = get("period");
    const department = get("department");
    const segment = get("segment");
    const project = get("project");
    const category = get("category");
    const version = get("version") || "v1";
    const amountRaw = pick(r, HEADER_ALIASES.amount);
    const amount = Number(String(amountRaw).replace(/[,，\s]/g, ""));

    const missing = [
      ["期间", period],
      ["部门", department],
      ["板块", segment],
      ["项目", project],
      ["科目", category],
    ]
      .filter(([, v]) => !v)
      .map(([n]) => n);
    if (missing.length) {
      skipped.push({ row: rowNum, reason: `缺少 ${missing.join("/")}` });
      return;
    }
    if (!Number.isFinite(amount)) {
      skipped.push({ row: rowNum, reason: `金额无法解析: ${String(amountRaw)}` });
      return;
    }
    rows.push({ period, department, segment, project, category, amount, version });
  });

  return { rows, skipped };
}
