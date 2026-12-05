import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { ParticipantRowDto } from "../../../shared/types";
import PageMeta from "../../components/common/PageMeta";
import { Field, GlassCard, Loading, Notice, PageHeader } from "../../components/glass/ui";
import { post } from "../../lib/api";
import { authClient } from "../../lib/auth-client";
import { useApi } from "../../lib/useApi";
import { useRounds } from "../../lib/useRounds";

type U = { id: string; name: string; email: string; username?: string | null; role?: string | null; banned?: boolean | null };

const realEmail = (e: string) => (e.endsWith("@users.family-day.invalid") ? "" : e);

function AddUser({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ name: "", username: "", email: "", password: "", role: "user" });
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (f.password.length < 8) return setError("Password needs 8 or more characters");
    const { error } = await authClient.admin.createUser({
      name: f.name,
      // Email is optional; the server fills in a placeholder when it is blank.
      email: f.email.trim() as string,
      password: f.password,
      role: f.role as "user" | "admin",
      data: { username: f.username.trim().toLowerCase() },
    });
    if (error) return setError(error.message ?? "Could not add user");
    setF({ name: "", username: "", email: "", password: "", role: "user" });
    setError("");
    onDone();
  }

  return (
    <form onSubmit={submit} className="glass space-y-4 p-6">
      <h2 className="text-lg font-bold">Add user</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name">
          <input className="field" required value={f.name} onChange={set("name")} />
        </Field>
        <Field label="Username" hint="3–30 letters, numbers, dot or underscore. Used to log in.">
          <input
            className="field"
            required
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            pattern="[A-Za-z0-9_.]{3,30}"
            value={f.username}
            onChange={set("username")}
          />
        </Field>
        <Field label="Email (optional)">
          <input className="field" type="email" value={f.email} onChange={set("email")} />
        </Field>
        <Field label="Temporary password" hint="Tell them to change it after logging in">
          <input className="field" required value={f.password} onChange={set("password")} />
        </Field>
        <Field label="Role">
          <select className="field" value={f.role} onChange={set("role")}>
            <option value="user">Member</option>
            <option value="admin">Admin</option>
          </select>
        </Field>
      </div>
      <Notice>{error}</Notice>
      <button className="btn-primary">Add user</button>
    </form>
  );
}

function UserRow({
  u,
  members,
  onChange,
}: {
  u: U;
  members: ParticipantRowDto[];
  onChange: () => void;
}) {
  const linked = members.find((m) => m.userId === u.id);
  const [resetting, setResetting] = useState(false);
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);

  async function run(p: Promise<{ error: { message?: string } | null }>, ok: string) {
    const { error } = await p;
    setMsg(error ? { tone: "bad", text: error.message ?? "Failed" } : { tone: "good", text: ok });
    if (!error) onChange();
  }

  async function link(participantId: string) {
    try {
      if (linked) await post(`/api/admin/participants/${linked.id}/link`, { userId: null }, "PATCH");
      if (participantId) await post(`/api/admin/participants/${participantId}/link`, { userId: u.id }, "PATCH");
      setMsg({ tone: "good", text: "Linked." });
      onChange();
    } catch (err) {
      setMsg({ tone: "bad", text: (err as Error).message });
    }
  }

  return (
    <li className="space-y-3 px-3 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">
            {u.name}
            {u.role === "admin" && <span className="ml-2 rounded-full bg-lagoon/15 px-2 py-0.5 text-xs text-lagoon dark:text-seafoam">Admin</span>}
            {u.banned && <span className="ml-2 rounded-full bg-hibiscus/15 px-2 py-0.5 text-xs text-hibiscus">Blocked</span>}
          </div>
          <div className="text-sm text-ink-soft dark:text-mist/70">
            {u.username ? `@${u.username}` : "No username"}
            {realEmail(u.email) && ` · ${realEmail(u.email)}`}
          </div>
        </div>
        <label className="text-sm">
          <span className="sr-only">Member in this round</span>
          <select className="field w-auto py-2 text-sm" value={linked?.id ?? ""} onChange={(e) => link(e.target.value)}>
            <option value="">Not linked</option>
            {members
              .filter((m) => !m.userId || m.userId === u.id)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName}
                </option>
              ))}
          </select>
        </label>
        <button className="btn-ghost py-2" onClick={() => setResetting((r) => !r)}>
          Reset password
        </button>
        {u.banned ? (
          <button className="btn-ghost py-2" onClick={() => run(authClient.admin.unbanUser({ userId: u.id }), "Unblocked.")}>
            Unblock
          </button>
        ) : (
          <button className="btn-ghost py-2" onClick={() => run(authClient.admin.banUser({ userId: u.id }), "Blocked.")}>
            Block
          </button>
        )}
      </div>
      {resetting && (
        <div className="flex flex-wrap gap-2">
          <input className="field max-w-xs py-2" placeholder="New password" value={pw} onChange={(e) => setPw(e.target.value)} />
          <button
            className="btn-primary py-2"
            disabled={pw.length < 8}
            onClick={() => {
              run(authClient.admin.setUserPassword({ userId: u.id, newPassword: pw }), "Password reset.");
              setPw("");
              setResetting(false);
            }}
          >
            Save password
          </button>
        </div>
      )}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
    </li>
  );
}

export default function Users() {
  const rounds = useRounds();
  const id = rounds.current?.id;
  const members = useApi<ParticipantRowDto[]>(id ? `/api/admin/collections/${id}/participants` : null);
  const [users, setUsers] = useState<U[] | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await authClient.admin.listUsers({ query: { limit: 500, sortBy: "name" } });
    if (error) setError(error.message ?? "Could not load users");
    else setUsers(data.users as U[]);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (!users && !error) return <Loading />;
  return (
    <div className="space-y-5">
      <PageMeta title="Users · Family Day" description="Users" />
      <PageHeader title="Users" action={!adding && <button className="btn-primary py-2" onClick={() => setAdding(true)}>Add user</button>} />
      {adding && (
        <AddUser
          onDone={() => {
            setAdding(false);
            load();
          }}
        />
      )}
      <Notice>{error}</Notice>
      {rounds.current && <p className="text-sm text-ink-soft dark:text-mist/70">Linking to members in {rounds.current.name}.</p>}
      <GlassCard className="p-2 sm:p-3">
        <ul className="divide-y divide-ink/10 dark:divide-white/10">
          {users?.map((u) => (
            <UserRow
              key={u.id}
              u={u}
              members={members.data ?? []}
              onChange={() => {
                load();
                members.reload();
              }}
            />
          ))}
        </ul>
      </GlassCard>
    </div>
  );
}
