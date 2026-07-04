import { useState } from "react";
import { api, ActualEntry } from "../api.js";
import { DimensionPicker, DimValue, emptyDims } from "./DimensionPicker.js";

export function Actuals({
  period,
  pending,
  onChange,
}: {
  period: string;
  pending: ActualEntry[];
  onChange: () => void;
}) {
  return (
    <div className="cols">
      <AddActual period={period} onChange={onChange} />
      <div>
        <PendingList items={pending} onChange={onChange} />
        <WecomDemo onChange={onChange} />
      </div>
    </div>
  );
}

// 手工录入一笔实际发生额
function AddActual({ period, onChange }: { period: string; onChange: () => void }) {
  const [dims, setDims] = useState<DimValue>(emptyDims);
  const [per, setPer] = useState(period);
  const [amount, setAmount] = useState("");
  const [applicant, setApplicant] = useState("");
  const [msg, setMsg] = useState("");
  const ready = per && dims.department && dims.segment && dims.project && dims.category && amount;

  const submit = async () => {
    if (!ready) return setMsg("请把维度和金额填全");
    try {
      const res = await api.addActual({ period: per, ...dims, amount: Number(amount), applicant });
      setMsg(res.alert ? `⚠️ ${res.alert.message}` : "✅ 已入账，未超预算");
      setAmount("");
      onChange();
    } catch (e) {
      setMsg("❌ " + (e as Error).message);
    }
  };

  return (
    <section className="card">
      <h3>录入实际发生额</h3>
      <label className="field"><span>期间</span><input value={per} onChange={(e) => setPer(e.target.value)} /></label>
      <DimensionPicker value={dims} onChange={setDims} />
      <label className="field"><span>金额</span><input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      <label className="field"><span>申请人</span><input value={applicant} onChange={(e) => setApplicant(e.target.value)} placeholder="可选" /></label>
      <button onClick={submit} disabled={!ready}>录入</button>
      {msg && <p className="muted">{msg}</p>}
    </section>
  );
}

// 待确认报销：确认科目/项目后入账 —— 「选择维护进预算」
function PendingList({ items, onChange }: { items: ActualEntry[]; onChange: () => void }) {
  return (
    <section className="card">
      <h3>待确认报销（维护进预算）</h3>
      {items.length === 0 && <p className="muted">没有待确认记录。</p>}
      {items.map((it) => <PendingRow key={it.id} it={it} onChange={onChange} />)}
    </section>
  );
}

function PendingRow({ it, onChange }: { it: ActualEntry; onChange: () => void }) {
  const [dims, setDims] = useState<DimValue>({
    department: it.department,
    segment: it.segment,
    project: it.project,
    category: it.category,
  });
  const [busy, setBusy] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);

  const confirm = async () => {
    setBusy(true);
    try {
      const res = await api.updateActual(it.id, { ...dims, status: "posted" });
      setAlert(res.alert ? `⚠️ ${res.alert.message}` : "✅ 已入账，未超预算");
      onChange();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pending">
      <div className="pending-info">
        <b>{it.applicant ?? "—"}</b> · ¥{it.amount.toLocaleString("zh-CN")}
        {it.spNo && <span className="muted"> · 单号 {it.spNo}</span>}
        {it.note && <div className="warn-note">{it.note}</div>}
      </div>
      <DimensionPicker value={dims} onChange={setDims} />
      <button onClick={confirm} disabled={busy}>确认入账</button>
      {alert && <span className="inline-alert">{alert}</span>}
    </div>
  );
}

function WecomDemo({ onChange }: { onChange: () => void }) {
  const [msg, setMsg] = useState("");
  const run = async () => {
    await api.triggerWecomDemo();
    setMsg("已模拟一笔企微报销 → 见上方「待确认报销」");
    onChange();
  };
  return (
    <section className="card">
      <h3>企业微信（演示）</h3>
      <p className="muted">桩模式。真实接入见 server/src/wecom/README.md</p>
      <button onClick={run}>模拟一笔报销回调</button>
      {msg && <p className="muted">{msg}</p>}
    </section>
  );
}
