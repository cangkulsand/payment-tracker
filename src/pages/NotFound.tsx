import { Link } from "react-router";
import PageMeta from "../components/common/PageMeta";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <PageMeta title="Page not found · Family Day" description="Page not found" />
      <div className="glass max-w-sm p-8 text-center">
        <h1 className="text-2xl font-bold">Page not found</h1>
        <p className="mt-2 text-ink-soft dark:text-mist/70">This link doesn't go anywhere.</p>
        <Link to="/" className="btn-primary mt-6">
          Go home
        </Link>
      </div>
    </main>
  );
}
