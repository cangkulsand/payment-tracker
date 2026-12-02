import { Route, BrowserRouter as Router, Routes } from "react-router";
import { ScrollToTop } from "./components/common/ScrollToTop";
import AppLayout from "./layout/AppLayout";
import Login from "./pages/Login";
import Account from "./pages/member/Account";
import Dashboard from "./pages/member/Dashboard";
import History from "./pages/member/History";
import Pay from "./pages/member/Pay";
import NotFound from "./pages/NotFound";
import { RequireAuth } from "./routes/RequireAuth";

function Placeholder({ title }: { title: string }) {
  return <h1 className="text-2xl font-bold">{title}</h1>;
}

export default function App() {
  return (
    <Router>
      <ScrollToTop />
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="pay" element={<Pay />} />
          <Route path="history" element={<History />} />
          <Route path="account" element={<Account />} />
          <Route path="admin/*" element={<RequireAuth role="admin"><Placeholder title="Admin" /></RequireAuth>} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Router>
  );
}
