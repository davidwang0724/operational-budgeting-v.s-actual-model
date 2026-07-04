import { useState } from "react";
import { api, setToken, User } from "../api.js";

export function Login({ onLogin }: { onLogin: (u: User) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const { token, user } = await api.login(username, password);
      setToken(token);
      onLogin(user);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <h1>预算 vs 实际 追踪</h1>
        <p className="muted">请登录</p>
        <input placeholder="用户名" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
        <input placeholder="密码" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <button disabled={busy}>{busy ? "登录中…" : "登录"}</button>
        {err && <p className="err-text">{err}</p>}
        <p className="muted small">演示账号：admin/admin123 · editor/editor123 · viewer/viewer123</p>
      </form>
    </div>
  );
}
