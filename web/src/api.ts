export type AlertLevel = "ok" | "near" | "over" | "off_budget";
export type Role = "admin" | "editor" | "viewer";

export interface User {
  id: number;
  username: string;
  displayName: string;
  role: Role;
  department: string | null;
}

export interface DashboardRow {
  period: string;
  department: string;
  segment: string;
  project: string;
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
  segment: string;
  project: string;
  category: string;
  amount: number;
  source: string;
  status: string;
  applicant?: string | null;
  note?: string | null;
  spNo?: string | null;
}

export interface Named {
  id: number;
  name: string;
}
export interface Proj {
  id: number;
  name: string;
  segment: string;
}

const TOKEN_KEY = "budget_token";
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string) => localStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

async function req(path: string, init: RequestInit = {}) {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const r = await fetch(`/api${path}`, { ...init, headers });
  if (r.status === 401) {
    clearToken();
    location.reload();
    throw new Error("未登录");
  }
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
  return r.json();
}

const jsonReq = (path: string, method: string, body: unknown) =>
  req(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

const qs = (params: Record<string, string | undefined>) => {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => v && p.set(k, v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

export const api = {
  login: (username: string, password: string): Promise<{ token: string; user: User }> =>
    jsonReq("/auth/login", "POST", { username, password }),
  me: (): Promise<User> => req("/auth/me"),

  // 基础数据
  departments: (): Promise<Named[]> => req("/departments"),
  segments: (): Promise<Named[]> => req("/segments"),
  projects: (segment?: string): Promise<Proj[]> => req(`/projects${qs({ segment })}`),
  categories: (): Promise<Named[]> => req("/categories"),
  addDim: (kind: "departments" | "segments" | "categories", name: string) => jsonReq(`/${kind}`, "POST", { name }),
  addProject: (name: string, segment: string) => jsonReq("/projects", "POST", { name, segment }),
  removeDim: (kind: string, id: number) => req(`/${kind}/${id}`, { method: "DELETE" }),

  // 看板 / 预算 / 实际
  periods: (): Promise<string[]> => req("/periods"),
  dashboard: (f: Partial<DashboardRow> = {}): Promise<DashboardResp> =>
    req(`/dashboard${qs(f as Record<string, string>)}`),
  addBudget: (body: Record<string, unknown>) => jsonReq("/budget", "POST", body),
  importBudget: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return req("/budget/import", { method: "POST", body: fd });
  },
  actuals: (params: { period?: string; status?: string } = {}): Promise<ActualEntry[]> =>
    req(`/actuals${qs(params)}`),
  addActual: (body: Record<string, unknown>) => jsonReq("/actuals", "POST", body),
  updateActual: (id: number, body: Record<string, unknown>) => jsonReq(`/actuals/${id}`, "PATCH", body),
  triggerWecomDemo: () => jsonReq("/wecom/callback", "POST", {}),
};
