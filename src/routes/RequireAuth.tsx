import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { Loading } from "../components/glass/ui";
import { authClient } from "../lib/auth-client";

export function RequireAuth({ role, children }: { role?: "admin"; children: ReactNode }) {
  const { data, isPending } = authClient.useSession();
  const loc = useLocation();
  if (isPending) return <Loading />;
  if (!data) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  if (role === "admin" && data.user.role !== "admin") return <Navigate to="/" replace />;
  return <>{children}</>;
}
