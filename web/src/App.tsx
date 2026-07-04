import { useEffect, useState, useCallback } from "react";
import { api, DashboardResp, ActualEntry } from "./api.js";
import { Dashboard } from "./components/Dashboard.js";
import { PendingActuals } from "./components/PendingActuals.js";
import { Tools } from "./components/Tools.js";

export function App() {
  const [periods, setPeriods] = useState<string[]>([]);
  const [period, setPeriod] = useState<string>("");
  const [data, setData] = useState<DashboardResp | null>(null);
  const [pending, setPending] = useState<ActualEntry[]>([]);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try {
      const p = await api.periods();
      setPeriods(p);
      const cur = period || p[0] || "";
      setPeriod(cur);
      const [d, pend] = await Promise.all([
        api.dashboard(cur || undefined),
        api.actuals({ status: "pending", ...(cur ? { period: cur } : {}) }),
      ]);
      setData(d);
      setPending(pend);
      setErr("");
    } catch (e) {
      setErr((e as Error).message + "（后端是否已在 3001 启动？）");
    }
  }, [period]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="app">
      <header>
        <h1>预算 vs 实际 追踪</h1>
        <div className="period">
          期间：
          <select value={period} onChange={(e) => setPeriod(e.target.value)}>
            {periods.length === 0 && <option value="">—</option>}
            {periods.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
      </header>

      {err && <div className="error">{err}</div>}
      {data && <Dashboard data={data} />}
      <PendingActuals items={pending} onChange={load} />
      <Tools period={period || "2026"} onChange={load} />
    </div>
  );
}
