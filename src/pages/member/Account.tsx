import { useState, type FormEvent } from "react";
import PageMeta from "../../components/common/PageMeta";
import { Field, Notice, PageHeader } from "../../components/glass/ui";
import { authClient } from "../../lib/auth-client";

export default function Account() {
  const { data } = authClient.useSession();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (next.length < 8) return setMsg({ tone: "bad", text: "New password needs 8 or more characters" });
    setBusy(true);
    const { error } = await authClient.changePassword({
      currentPassword: current,
      newPassword: next,
      revokeOtherSessions: true,
    });
    setBusy(false);
    if (error) setMsg({ tone: "bad", text: error.status === 400 ? "Current password is wrong" : (error.message ?? "Could not change password") });
    else {
      setMsg({ tone: "good", text: "Password changed." });
      setCurrent("");
      setNext("");
    }
  }

  return (
    <form onSubmit={submit} className="glass max-w-md space-y-5 p-6 sm:p-8">
      <PageMeta title="Account · Family Day" description="Your account" />
      <PageHeader title="My account" />
      <p className="text-ink-soft dark:text-mist/70">
        {data?.user.name} · {data?.user.email}
      </p>
      <Field label="Current password">
        <input className="field" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
      </Field>
      <Field label="New password">
        <input className="field" type="password" autoComplete="new-password" required value={next} onChange={(e) => setNext(e.target.value)} />
      </Field>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <button className="btn-primary" disabled={busy}>
        Change password
      </button>
    </form>
  );
}
