import { useState } from "react";
import { ActualEntry, api } from "../api.js";

// 「待确认」列表：来自报销的记录在这里由财务确认科目后入账 —— 对应「选择维护进预算」
export function PendingActuals({ items, onChange }: { items: ActualEntry[]; onChange: () => void }) {
  return (
    <section className="card">
      <h2>待确认报销（维护进预算）</h2>
      {items.length === 0 && <p className="muted">没有待确认记录。</p>}
      {items.map((it) => <PendingRow key={it.id} it={it} onChange={onChange} />)}
    </section>
  );
}

function PendingRow({ it, onChange }: { it: ActualEntry; onChange: () => void }) {
  const [category, setCategory] = useState(it.category);
  const [busy, setBusy] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);

  const confirm = async () => {
    setBusy(true);
    try {
      const res = await api.updateActual(it.id, { category, status: "posted" });
      setAlert(res.alert ? `⚠️ ${res.alert.message}` : "✅ 已入账，未超预算");
      onChange();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pending">
      <div className="pending-info">
        <b>{it.applicant ?? "—"}</b> · {it.department} · ¥{it.amount.toLocaleString("zh-CN")}
        {it.spNo && <span className="muted"> · 单号 {it.spNo}</span>}
        {it.note && <div className="warn-note">{it.note}</div>}
      </div>
      <label>预算科目 <input value={category} onChange={(e) => setCategory(e.target.value)} /></label>
      <button onClick={confirm} disabled={busy}>确认入账</button>
      {alert && <span className="inline-alert">{alert}</span>}
    </div>
  );
}
