export type AlertLevel = "ok" | "near" | "over" | "off_budget";

export interface DashboardRow {
  period: string;
  department: string;
  category: string;
  budget: number;
  posted: number;
  inTransit: number;
  remaining: number;
  executionRate: number;
  alert: AlertLevel;
  message: string;
}

export interface DashboardResp {
  rows: DashboardRow[];
  summary: { over: number; offBudget: number; near: number; totalBudget: number; totalPosted: number };
}

export interface ActualEntry {
  id: number;
  period: string;
  department: string;
  category: string;
  amount: number;
  source: string;
  status: string;
  applicant?: string | null;
  note?: string | null;
  spNo?: string | null;
}

const j = async (r: Response) => {
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
  return r.json();
};

export const api = {
  dashboard: (period?: string): Promise<DashboardResp> =>
    fetch(`/api/dashboard${period ? `?period=${encodeURIComponent(period)}` : ""}`).then(j),
  periods: (): Promise<string[]> => fetch("/api/periods").then(j),
  actuals: (params: { period?: string; status?: string } = {}): Promise<ActualEntry[]> => {
    const q = new URLSearchParams(params as Record<string, string>).toString();
    return fetch(`/api/actuals${q ? `?${q}` : ""}`).then(j);
  },
  addActual: (body: Partial<ActualEntry>) =>
    fetch("/api/actuals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(j),
  updateActual: (id: number, body: Partial<ActualEntry>) =>
    fetch(`/api/actuals/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(j),
  importBudget: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return fetch("/api/budget/import", { method: "POST", body: fd }).then(j);
  },
  triggerWecomDemo: () =>
    fetch("/api/wecom/callback", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }).then(j),
};
