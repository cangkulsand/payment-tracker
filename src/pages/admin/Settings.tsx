import { useEffect, useState, type FormEvent } from "react";
import PageMeta from "../../components/common/PageMeta";
import { Field, Loading, Notice, PageHeader } from "../../components/glass/ui";
import { post } from "../../lib/api";
import { useApi } from "../../lib/useApi";

type S = { fundAccountNo: string | null; fundAccountName: string | null };

export default function Settings() {
  const { data, loading } = useApi<S>("/api/admin/settings");
  const [no, setNo] = useState("");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);

  useEffect(() => {
    if (data) {
      setNo(data.fundAccountNo ?? "");
      setName(data.fundAccountName ?? "");
    }
  }, [data]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await post("/api/admin/settings", { fundAccountNo: no, fundAccountName: name }, "PUT");
      setMsg({ tone: "good", text: "Saved." });
    } catch (err) {
      setMsg({ tone: "bad", text: (err as Error).message });
    }
  }

  if (loading) return <Loading />;
  return (
    <form onSubmit={submit} className="glass max-w-xl space-y-5 p-6 sm:p-8">
      <PageMeta title="Settings · Family Day" description="Settings" />
      <PageHeader title="Settings" />
      <p className="text-ink-soft dark:text-mist/70">The bank account members pay into. Receipts paid to another account get flagged.</p>
      <Field label="Account number">
        <input className="field money" inputMode="numeric" value={no} onChange={(e) => setNo(e.target.value)} />
      </Field>
      <Field label="Account name">
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <button className="btn-primary">Save</button>
    </form>
  );
}
