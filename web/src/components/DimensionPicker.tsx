import { useEffect, useState } from "react";
import { api, Named, Proj } from "../api.js";

export interface DimValue {
  department: string;
  segment: string;
  project: string;
  category: string;
}

export const emptyDims: DimValue = { department: "", segment: "", project: "", category: "" };

// 部门 / 板块 / 项目(随板块联动) / 科目 —— 预算填报和报销共用
export function DimensionPicker({ value, onChange }: { value: DimValue; onChange: (v: DimValue) => void }) {
  const [departments, setDepartments] = useState<Named[]>([]);
  const [segments, setSegments] = useState<Named[]>([]);
  const [categories, setCategories] = useState<Named[]>([]);
  const [projects, setProjects] = useState<Proj[]>([]);

  useEffect(() => {
    api.departments().then(setDepartments);
    api.segments().then(setSegments);
    api.categories().then(setCategories);
  }, []);

  // 板块变了 → 重新拉该板块下的项目，并清空已选项目
  useEffect(() => {
    if (!value.segment) {
      setProjects([]);
      return;
    }
    api.projects(value.segment).then(setProjects);
  }, [value.segment]);

  const set = (patch: Partial<DimValue>) => onChange({ ...value, ...patch });

  return (
    <div className="dim-grid">
      <Field label="部门">
        <select value={value.department} onChange={(e) => set({ department: e.target.value })}>
          <option value="">选择部门</option>
          {departments.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
        </select>
      </Field>
      <Field label="板块">
        <select value={value.segment} onChange={(e) => set({ segment: e.target.value, project: "" })}>
          <option value="">选择板块</option>
          {segments.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
        </select>
      </Field>
      <Field label="项目">
        <select value={value.project} disabled={!value.segment} onChange={(e) => set({ project: e.target.value })}>
          <option value="">{value.segment ? "选择项目" : "先选板块"}</option>
          {projects.map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
        </select>
      </Field>
      <Field label="科目">
        <select value={value.category} onChange={(e) => set({ category: e.target.value })}>
          <option value="">选择科目</option>
          {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
        </select>
      </Field>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
