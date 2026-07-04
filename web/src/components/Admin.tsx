import { useEffect, useState } from "react";
import { api, Named, Proj } from "../api.js";

// 管理员维护基础数据：部门 / 板块 / 项目(挂板块) / 科目
export function Admin() {
  return (
    <div className="admin-grid">
      <SimpleList kind="departments" title="部门" />
      <SegmentProjects />
      <SimpleList kind="categories" title="预算科目" />
    </div>
  );
}

function SimpleList({ kind, title }: { kind: "departments" | "categories"; title: string }) {
  const [items, setItems] = useState<Named[]>([]);
  const [name, setName] = useState("");
  const load = () => (kind === "departments" ? api.departments() : api.categories()).then(setItems);
  useEffect(() => { load(); }, []);

  const add = async () => {
    if (!name.trim()) return;
    await api.addDim(kind, name.trim());
    setName("");
    load();
  };
  const remove = async (id: number) => { await api.removeDim(kind, id); load(); };

  return (
    <section className="card">
      <h3>{title}</h3>
      <div className="add-row">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={`新增${title}`} onKeyDown={(e) => e.key === "Enter" && add()} />
        <button onClick={add}>添加</button>
      </div>
      <ul className="chips">
        {items.map((it) => (
          <li key={it.id}>{it.name}<button className="x" onClick={() => remove(it.id)}>×</button></li>
        ))}
      </ul>
    </section>
  );
}

function SegmentProjects() {
  const [segments, setSegments] = useState<Named[]>([]);
  const [projects, setProjects] = useState<Proj[]>([]);
  const [segName, setSegName] = useState("");
  const [projName, setProjName] = useState("");
  const [projSeg, setProjSeg] = useState("");

  const load = async () => {
    setSegments(await api.segments());
    setProjects(await api.projects());
  };
  useEffect(() => { load(); }, []);

  const addSeg = async () => { if (!segName.trim()) return; await api.addDim("segments", segName.trim()); setSegName(""); load(); };
  const addProj = async () => {
    if (!projName.trim() || !projSeg) return;
    await api.addProject(projName.trim(), projSeg);
    setProjName("");
    load();
  };

  return (
    <section className="card">
      <h3>板块 &amp; 项目</h3>
      <div className="add-row">
        <input value={segName} onChange={(e) => setSegName(e.target.value)} placeholder="新增板块" onKeyDown={(e) => e.key === "Enter" && addSeg()} />
        <button onClick={addSeg}>加板块</button>
      </div>
      <div className="add-row">
        <select value={projSeg} onChange={(e) => setProjSeg(e.target.value)}>
          <option value="">选板块</option>
          {segments.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
        </select>
        <input value={projName} onChange={(e) => setProjName(e.target.value)} placeholder="新增项目" onKeyDown={(e) => e.key === "Enter" && addProj()} />
        <button onClick={addProj}>加项目</button>
      </div>
      <ul className="tree">
        {segments.map((s) => (
          <li key={s.id}>
            <b>{s.name}</b>
            <ul>
              {projects.filter((p) => p.segment === s.name).map((p) => <li key={p.id}>{p.name}</li>)}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
