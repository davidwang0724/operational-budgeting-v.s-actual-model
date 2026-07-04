import { useRef, useState } from "react";
import { api } from "../api.js";

// 导入预算 Excel + 手工录实际 + 模拟一笔企微报销
export function Tools({ period, onChange }: { period: string; onChange: () => void }) {
  return (
    <div className="tools">
      <ImportPanel onChange={onChange} />
      <AddActual period={period} onChange={onChange} />
      <WecomDemo onChange={onChange} />
    </div>
  );
}

function ImportPanel({ onChange }: { onChange: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState("");

  const upload = async (file: File) => {
    setMsg("导入中…");
    try {
      const res = await api.importBudget(file);
      setMsg(`导入 ${res.imported} 行${res.skipped?.length ? `，跳过 ${res.skipped.length} 行` : ""}`);
      onChange();
    } catch (e) {
      setMsg("导入失败：" + (e as Error).message);
    }
  };

  return (
    <section className="card">
      <h3>导入预算 (Excel)</h3>
      <p className="muted">列：期间 / 部门 / 预算科目 / 项目(可选) / 预算金额</p>
      <input ref={ref} type="file" accept=".xlsx,.xls" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      {msg && <p className="muted">{msg}</p>}
    </section>
  );
}

function AddActual({ period, onChange }: { period: string; onChange: () => void }) {
  const [f, setF] = useState({ department: "", category: "", amount: "", applicant: "" });
  const [msg, setMsg] = useState("");
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async () => {
    if (!f.department || !f.category || !f.amount) return setMsg("部门/科目/金额必填");
    const res = await api.addActual({ period, ...f, amount: Number(f.amount) } as never);
    setMsg(res.alert ? `⚠️ ${res.alert.message}` : "✅ 已入账");
    setF({ department: "", category: "", amount: "", applicant: "" });
    onChange();
  };

  return (
    <section className="card">
      <h3>手工录入实际发生额</h3>
      <div className="form">
        <input placeholder="部门" value={f.department} onChange={set("department")} />
        <input placeholder="预算科目" value={f.category} onChange={set("category")} />
        <input placeholder="金额" type="number" value={f.amount} onChange={set("amount")} />
        <input placeholder="申请人(可选)" value={f.applicant} onChange={set("applicant")} />
        <button onClick={submit}>录入</button>
      </div>
      {msg && <p className="muted">{msg}</p>}
    </section>
  );
}

function WecomDemo({ onChange }: { onChange: () => void }) {
  const [msg, setMsg] = useState("");
  const run = async () => {
    await api.triggerWecomDemo();
    setMsg("已模拟一笔企微报销 → 见「待确认报销」");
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
