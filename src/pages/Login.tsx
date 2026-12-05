import { useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { Field, Notice } from "../components/glass/ui";
import { authClient } from "../lib/auth-client";

export default function Login() {
  const { data } = authClient.useSession();
  const nav = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? "/";
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (data) return <Navigate to={from} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const id = login.trim();
    const { error } = id.includes("@")
      ? await authClient.signIn.email({ email: id, password })
      : await authClient.signIn.username({ username: id, password });
    setBusy(false);
    if (error) setError(error.status === 401 ? "Wrong username or password" : (error.message ?? "Could not log in"));
    else nav(from, { replace: true });
  }

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <form onSubmit={submit} className="glass w-full max-w-sm space-y-5 p-7">
        <div>
          <div aria-hidden className="mb-4 flex gap-1.5">
            {["bg-seafoam", "bg-seafoam", "bg-mango", "bg-white/60", "bg-white/60"].map((c, i) => (
              <span key={i} className={`h-3 w-6 rounded-full ${c}`} />
            ))}
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight">Family Day</h1>
          <p className="mt-1 text-ink-soft dark:text-mist/70">Log in to see your payments.</p>
        </div>
        <Field label="Username">
          <input
            className="field"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            value={login}
            onChange={(e) => setLogin(e.target.value)}
          />
        </Field>
        <Field label="Password">
          <input
            className="field"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <Notice>{error}</Notice>
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? "Logging in…" : "Log in"}
        </button>
      </form>
    </main>
  );
}
