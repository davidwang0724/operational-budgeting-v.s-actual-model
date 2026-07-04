import { useState } from "react";
import { api } from "../api.js";
import { DimensionPicker, DimValue, emptyDims } from "./DimensionPicker.js";

// 业务人员填预算：选 部门/板块/项目/科目，填期间+金额
export function BudgetEntry({ period, onChange }: { period: string; onChange: () => void }) {
  const [dims, setDims] = useState<DimValue>(emptyDims);
  const [per, setPer] = useState(period);
  const [amount, setAmount] = useState("");
  const [msg, setMsg] = useState("");

  const ready = per && dims.department && dims.segment && dims.project && dims.category && amount;

  const submit = async () => {
    if (!ready) return setMsg("请把 期间/部门/板块/项目/科目/金额 都填上");
    try {
      await api.addBudget({ period: per, ...dims, amount: Number(amount) });
      setMsg("✅ 已保存预算");
      setAmount("");
      onChange();
    } catch (e) {
      setMsg("❌ " + (e as Error).message);
    }
  };

  return (
    <div className="cols">
      <section className="card">
        <h3>填写预算</h3>
        <label className="field">
          <span>期间</span>
          <input value={per} onChange={(e) => setPer(e.target.value)} placeholder="如 2026 或 2026-Q1" />
        </label>
        <DimensionPicker value={dims} onChange={setDims} />
        <label className="field">
          <span>预算金额</span>
          <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="金额" />
        </label>
        <button onClick={submit} disabled={!ready}>保存预算</button>
        {msg && <p className="muted">{msg}</p>}
      </section>

      <ImportPanel onChange={onChange} />
    </div>
  );
}

function ImportPanel({ onChange }: { onChange: () => void }) {
  const [msg, setMsg] = useState("");
  const upload = async (file: File) => {
    setMsg("导入中…");
    try {
      const res = await api.importBudget(file);
      setMsg(`导入 ${res.imported} 行${res.skipped?.length ? `，跳过 ${res.skipped.length} 行（表头需含 期间/部门/板块/项目/预算科目/预算金额）` : ""}`);
      onChange();
    } catch (e) {
      setMsg("导入失败：" + (e as Error).message);
    }
  };
  return (
    <section className="card">
      <h3>批量导入 (Excel)</h3>
      <p className="muted">列：期间 / 部门 / 板块 / 项目 / 预算科目 / 预算金额</p>
      <input type="file" accept=".xlsx,.xls" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      {msg && <p className="muted">{msg}</p>}
    </section>
  );
}
