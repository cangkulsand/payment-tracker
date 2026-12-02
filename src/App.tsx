import { Route, BrowserRouter as Router, Routes } from "react-router";
import { ScrollToTop } from "./components/common/ScrollToTop";
import NotFound from "./pages/OtherPage/NotFound";

function Placeholder() {
  return <div className="p-10 text-center text-2xl">Family Day</div>;
}

export default function App() {
  return (
    <Router>
      <ScrollToTop />
      <Routes>
        <Route index path="/" element={<Placeholder />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Router>
  );
}
