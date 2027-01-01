import { lazy, Suspense } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
} from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { useAuth } from "./context/auth";
import Layout from "./components/Layout";
import Login from "./pages/Login";
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Offers = lazy(() => import("./pages/Offers"));
const Candidates = lazy(() => import("./pages/Candidates"));
const Ranking = lazy(() => import("./pages/Ranking"));
const Agent = lazy(() => import("./pages/Agent"));
const Profile = lazy(() => import("./pages/Profile"));
const Settings = lazy(() => import("./pages/Settings"));
const Applications = lazy(() => import("./pages/Applications"));
const Interviews = lazy(() => import("./pages/Interviews"));
import Notifications, { Activity } from "./pages/Notifications";
const Reports = lazy(() => import("./pages/Reports"));
import { CandidateDashboard, CandidateOffers, CandidateApplications, CandidateResumes, CandidateInterviews, CandidateAssistant } from "./pages/CandidateSpace";
import "./product.css";
import "./brand.css";
import "./features.css";
import "./responsive.css";
const Simulation = lazy(() => import("./pages/Simulation"));
function Protected({ candidate = false }: { candidate?: boolean }) {
  const { user, token, loading, error, refresh } = useAuth();
  if (loading)
    return (
      <div className="session-screen" role="status">
        Chargement de votre espace…
      </div>
    );
  if (!token) return <Navigate to="/login" replace />;
  if (error)
    return (
      <div className="session-screen">
        <p role="alert">{error}</p>
        <button onClick={() => refresh().catch(() => {})}>Réessayer</button>
      </div>
    );
  if (!user) return <Navigate to="/login" replace />;
  if (candidate && user.role !== "CANDIDATE")
    return <Navigate to="/" replace />;
  if (!candidate && user.role === "CANDIDATE")
    return <Navigate to="/candidate" replace />;
  return <Layout />;
}
function Shared() {
  return <Outlet />;
}
export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Suspense
          fallback={
            <div className="session-screen" role="status">
              Chargement de la page…
            </div>
          }
        >
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route element={<Protected />}>
              <Route index element={<Dashboard />} />
              <Route path="offers" element={<Offers />} />
              <Route path="candidates" element={<Candidates />} />
              <Route path="applications" element={<Applications />} />
              <Route path="ranking" element={<Ranking />} />
              <Route path="agent" element={<Agent />} />
              <Route path="interviews" element={<Interviews />} />
              <Route path="reports" element={<Reports />} />
              <Route element={<Shared />}>
                <Route path="profile" element={<Profile />} />
                <Route path="settings" element={<Settings />} />
                <Route path="notifications" element={<Notifications />} />
                <Route path="activity" element={<Activity />} />
              </Route>
            </Route>
            <Route path="candidate" element={<Protected candidate />}>
              <Route index element={<CandidateDashboard />} />
              <Route path="offers" element={<CandidateOffers />} />
              <Route path="applications" element={<CandidateApplications />} />
              <Route path="resumes" element={<CandidateResumes />} />
              <Route path="interviews" element={<CandidateInterviews />} />
              <Route path="simulation" element={<Simulation />} />
              <Route path="assistant" element={<CandidateAssistant />} />
              <Route path="profile" element={<Profile />} />
              <Route path="settings" element={<Settings />} />
              <Route path="notifications" element={<Notifications />} />
              <Route path="activity" element={<Activity />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}
