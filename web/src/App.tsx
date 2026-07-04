import { useEffect, useState, useCallback } from "react";
import { api, DashboardResp, ActualEntry, User, getToken, clearToken } from "./api.js";
import { Login } from "./components/Login.js";
import { Dashboard } from "./components/Dashboard.js";
import { BudgetEntry } from "./components/BudgetEntry.js";
import { Actuals } from "./components/Actuals.js";
import { Admin } from "./components/Admin.js";

type Tab = "dashboard" | "budget" | "actuals" | "admin";

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (!getToken()) return setChecking(false);
    api.me().then(setUser).catch(() => clearToken()).finally(() => setChecking(false));
  }, []);

  if (checking) return <div className="login-wrap"><p className="muted">加载中…</p></div>;
  if (!user) return <Login onLogin={setUser} />;
  return <Main user={user} onLogout={() => { clearToken(); setUser(null); }} />;
}

function Main({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [periods, setPeriods] = useState<string[]>([]);
  const [period, setPeriod] = useState("");
  const [data, setData] = useState<DashboardResp | null>(null);
  const [pending, setPending] = useState<ActualEntry[]>([]);
  const [err, setErr] = useState("");

  const canEdit = user.role === "admin" || user.role === "editor";

  const load = useCallback(async () => {
    try {
      const p = await api.periods();
      setPeriods(p);
      const cur = period || p[0] || "2026";
      if (!period) setPeriod(cur);
      const [d, pend] = await Promise.all([
        api.dashboard({ period: cur }),
        api.actuals({ status: "pending", period: cur }),
      ]);
      setData(d);
      setPending(pend);
      setErr("");
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [period]);

  useEffect(() => { load(); }, [load]);

  const tabs: { key: Tab; label: string; show: boolean }[] = [
    { key: "dashboard", label: "看板", show: true },
    { key: "budget", label: "填预算", show: canEdit },
    { key: "actuals", label: "实际/报销", show: canEdit },
    { key: "admin", label: "基础数据", show: user.role === "admin" },
  ];

  return (
    <div className="app">
      <header>
        <h1>预算 vs 实际 追踪</h1>
        <div className="userbar">
          <span className="muted">{user.displayName}（{roleLabel(user.role)}）</span>
          <button className="ghost" onClick={onLogout}>退出</button>
        </div>
      </header>

      <nav className="tabs">
        {tabs.filter((t) => t.show).map((t) => (
          <button key={t.key} className={tab === t.key ? "active" : ""} onClick={() => setTab(t.key)}>{t.label}</button>
        ))}
        <div className="period">
          期间：
          <select value={period} onChange={(e) => setPeriod(e.target.value)}>
            {periods.length === 0 && <option value="2026">2026</option>}
            {periods.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
      </nav>

      {err && <div className="error">{err}</div>}
      {tab === "dashboard" && data && <Dashboard data={data} />}
      {tab === "budget" && canEdit && <BudgetEntry period={period || "2026"} onChange={load} />}
      {tab === "actuals" && canEdit && <Actuals period={period || "2026"} pending={pending} onChange={load} />}
      {tab === "admin" && user.role === "admin" && <Admin />}
    </div>
  );
}

const roleLabel = (r: string) => ({ admin: "管理员", editor: "填报", viewer: "只读" }[r] ?? r);
