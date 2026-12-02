import { lazy, Suspense } from "react";
import { Loading } from "./components/glass/ui";
import { Outlet, Route, BrowserRouter as Router, Routes } from "react-router";
import { ScrollToTop } from "./components/common/ScrollToTop";
import AppLayout from "./layout/AppLayout";
import Login from "./pages/Login";
import Account from "./pages/member/Account";
import Dashboard from "./pages/member/Dashboard";
import History from "./pages/member/History";
import Pay from "./pages/member/Pay";
import NotFound from "./pages/NotFound";
import { RequireAuth } from "./routes/RequireAuth";
const Users = lazy(() => import("./pages/admin/Users"));
const AdminSettings = lazy(() => import("./pages/admin/Settings"));
const RecordPayment = lazy(() => import("./pages/admin/RecordPayment"));
const Queue = lazy(() => import("./pages/admin/Queue"));
const Participants = lazy(() => import("./pages/admin/Participants"));
const ParticipantDetail = lazy(() => import("./pages/admin/ParticipantDetail"));
const Collections = lazy(() => import("./pages/admin/Collections"));
const AdminHome = lazy(() => import("./pages/admin/AdminHome"));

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
          <Route path="admin" element={<RequireAuth role="admin"><Suspense fallback={<Loading />}><Outlet /></Suspense></RequireAuth>}>
            <Route index element={<AdminHome />} />
            <Route path="receipts" element={<Queue />} />
            <Route path="members" element={<Participants />} />
            <Route path="members/:id" element={<ParticipantDetail />} />
            <Route path="record" element={<RecordPayment />} />
            <Route path="rounds" element={<Collections />} />
            <Route path="users" element={<Users />} />
            <Route path="settings" element={<AdminSettings />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Router>
  );
}
