import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router";
import type { PaymentDto } from "../../shared/types";
import { useTheme } from "../context/ThemeContext";
import {
  CalenderIcon,
  DollarLineIcon,
  FileIcon,
  GridIcon,
  GroupIcon,
  LogoutIcon,
  MoonIcon,
  PieChartIcon,
  SettingsAltIcon,
  SunIcon,
  TimeIcon,
  UserCircleIcon,
} from "../icons";
import { authClient } from "../lib/auth-client";
import { useApi } from "../lib/useApi";
import { cn } from "../utils";

type Item = { to: string; label: string; icon: ReactNode; end?: boolean; badge?: number };

const memberItems: Item[] = [
  { to: "/", label: "Home", icon: <GridIcon />, end: true },
  { to: "/pay", label: "Pay", icon: <DollarLineIcon /> },
  { to: "/history", label: "History", icon: <TimeIcon /> },
];

function adminItems(pending: number): Item[] {
  return [
    { to: "/admin", label: "Admin", icon: <PieChartIcon />, end: true },
    { to: "/admin/receipts", label: "Receipts", icon: <FileIcon />, badge: pending },
    { to: "/admin/members", label: "Members", icon: <GroupIcon /> },
    { to: "/admin/rounds", label: "Rounds", icon: <CalenderIcon /> },
    { to: "/admin/users", label: "Users", icon: <UserCircleIcon /> },
    { to: "/admin/settings", label: "Settings", icon: <SettingsAltIcon /> },
  ];
}

function NavItem({ item, compact }: { item: Item; compact?: boolean }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(
          "relative flex items-center gap-3 rounded-2xl font-semibold transition",
          compact ? "flex-1 flex-col gap-1 px-1 py-2 text-xs" : "px-4 py-3 text-sm",
          isActive
            ? "bg-lagoon text-white dark:bg-seafoam dark:text-night"
            : "text-ink-soft hover:bg-white/60 dark:text-mist/75 dark:hover:bg-white/10",
        )
      }
    >
      <span className="[&_svg]:size-5">{item.icon}</span>
      {item.label}
      {!!item.badge && (
        <span
          className={cn(
            "money rounded-full bg-hibiscus px-2 py-0.5 text-xs font-bold text-white",
            compact ? "absolute top-0.5 right-1/4" : "ml-auto",
          )}
        >
          {item.badge}
        </span>
      )}
    </NavLink>
  );
}

function ThemeButton() {
  const { theme, toggleTheme } = useTheme();
  return (
    <button
      onClick={toggleTheme}
      className="btn-ghost size-11 p-0 [&_svg]:size-5"
      aria-label={theme === "dark" ? "Light mode" : "Dark mode"}
    >
      {theme === "dark" ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}

export default function AppLayout() {
  const { data } = authClient.useSession();
  const nav = useNavigate();
  const isAdmin = data?.user.role === "admin";
  const { data: pending } = useApi<PaymentDto[]>(isAdmin ? "/api/admin/payments?status=pending" : null);
  const admin = isAdmin ? adminItems(pending?.length ?? 0) : [];

  async function logOut() {
    await authClient.signOut();
    nav("/login", { replace: true });
  }

  return (
    <div className="min-h-dvh lg:flex">
      {/* Desktop sidebar */}
      <aside className="glass sticky top-4 m-4 hidden h-[calc(100dvh-2rem)] w-64 shrink-0 flex-col p-4 lg:flex">
        <Link to="/" className="px-3 pt-2 pb-6 text-xl font-extrabold tracking-tight">
          Family Day
        </Link>
        <nav className="space-y-1">
          {memberItems.map((i) => (
            <NavItem key={i.to} item={i} />
          ))}
        </nav>
        {isAdmin && (
          <nav className="mt-6 space-y-1 border-t border-ink/10 pt-6 dark:border-white/10">
            {admin.map((i) => (
              <NavItem key={i.to} item={i} />
            ))}
          </nav>
        )}
        <div className="mt-auto flex items-center gap-2 border-t border-ink/10 pt-4 dark:border-white/10">
          <Link to="/account" className="min-w-0 flex-1 truncate rounded-xl px-3 py-2 text-sm font-semibold hover:bg-white/60 dark:hover:bg-white/10">
            {data?.user.name}
          </Link>
          <ThemeButton />
          <button onClick={logOut} className="btn-ghost size-11 p-0 [&_svg]:size-5" aria-label="Log out">
            <LogoutIcon />
          </button>
        </div>
      </aside>

      {/* Phone top bar */}
      <header className="flex items-center justify-between px-4 pt-4 lg:hidden">
        <Link to="/" className="text-lg font-extrabold tracking-tight">
          Family Day
        </Link>
        <div className="flex gap-2">
          <ThemeButton />
          <UserMenu name={data?.user.name} onLogOut={logOut} />
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-4 pb-28 lg:px-8 lg:pt-8 lg:pb-10">
        <Outlet />
      </main>

      {/* Phone bottom tabs */}
      <nav className="glass fixed inset-x-3 bottom-3 z-40 flex gap-1 p-1.5 lg:hidden">
        {memberItems.map((i) => (
          <NavItem key={i.to} item={i} compact />
        ))}
        {isAdmin && <NavItem item={{ ...admin[0], badge: pending?.length }} compact />}
      </nav>
    </div>
  );
}

/** Phone header: user icon opens a small menu (account, log out). */
function UserMenu({ name, onLogOut }: { name?: string; onLogOut: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  const item = "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold hover:bg-white/60 dark:hover:bg-white/10 [&_svg]:size-5";
  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="btn-ghost size-11 p-0 [&_svg]:size-5"
        aria-label="My menu"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <UserCircleIcon />
      </button>
      {open && (
        <div role="menu" className="glass absolute right-0 z-50 mt-2 w-56 p-1.5 shadow-lg">
          {name && <p className="truncate px-3 pt-2 pb-1 text-xs font-semibold opacity-60">{name}</p>}
          <Link to="/account" role="menuitem" className={item} onClick={() => setOpen(false)}>
            <UserCircleIcon /> Account &amp; password
          </Link>
          <button type="button" role="menuitem" className={item} onClick={() => { setOpen(false); onLogOut(); }}>
            <LogoutIcon /> Log out
          </button>
        </div>
      )}
    </div>
  );
}
