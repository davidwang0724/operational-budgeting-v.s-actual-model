import { DashboardResp, DashboardRow, AlertLevel } from "../api.js";

const ALERT_META: Record<AlertLevel, { label: string; cls: string }> = {
  ok: { label: "正常", cls: "ok" },
  near: { label: "接近预算", cls: "near" },
  over: { label: "超预算", cls: "over" },
  off_budget: { label: "预算外", cls: "off" },
};

const money = (n: number) => n.toLocaleString("zh-CN", { maximumFractionDigits: 0 });

export function Dashboard({ data }: { data: DashboardResp }) {
  const { rows, summary } = data;
  return (
    <section className="card">
      <div className="summary">
        <Stat label="总预算" value={`¥${money(summary.totalBudget)}`} />
        <Stat label="已入账实际" value={`¥${money(summary.totalPosted)}`} />
        <Stat label="超预算科目" value={String(summary.over)} tone={summary.over ? "over" : undefined} />
        <Stat label="预算外科目" value={String(summary.offBudget)} tone={summary.offBudget ? "off" : undefined} />
        <Stat label="接近预算" value={String(summary.near)} tone={summary.near ? "near" : undefined} />
      </div>

      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>部门</th><th>板块</th><th>项目</th><th>科目</th>
              <th className="num">预算</th><th className="num">已入账</th><th className="num">在途</th>
              <th className="num">剩余</th><th>执行率</th><th>状态</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => <Row key={i} r={r} />)}
            {rows.length === 0 && <tr><td colSpan={10} className="empty">暂无数据，去「填预算」或导入 Excel。</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Row({ r }: { r: DashboardRow }) {
  const meta = ALERT_META[r.alert];
  const pct = Math.min(r.executionRate * 100, 100);
  return (
    <tr>
      <td>{r.department}</td>
      <td>{r.segment}</td>
      <td>{r.project}</td>
      <td>{r.category}</td>
      <td className="num">{r.budget ? money(r.budget) : "—"}</td>
      <td className="num">{money(r.posted)}</td>
      <td className="num">{r.inTransit ? money(r.inTransit) : "—"}</td>
      <td className={"num " + (r.remaining < 0 ? "neg" : "")}>{money(r.remaining)}</td>
      <td>
        <div className="bar"><div className={"bar-fill " + meta.cls} style={{ width: `${pct}%` }} /></div>
        <span className="pct">{(r.executionRate * 100).toFixed(0)}%</span>
      </td>
      <td><span className={"badge " + meta.cls} title={r.message}>{meta.label}</span></td>
    </tr>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className={"stat " + (tone ?? "")}>
      <div className="stat-val">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}
