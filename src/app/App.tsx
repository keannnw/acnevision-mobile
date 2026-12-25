import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../features/auth/store/auth';
import { Layout } from './components/Layout';
import { RequireAdmin, RequireAuth } from './components/guards';
import { AppSplashLoader } from './components/mobile/AppSplashLoader';
import Home from '../features/home/Home';
import HowItWorks from '../features/home/HowItWorks';
import Scan from '../features/scan/pages/Scan';
import PhotoPreview from '../features/scan/pages/PhotoPreview';
import Result from '../features/analysis/pages/Result';
import DetectResult from '../features/analysis/pages/DetectResult';
import About from '../features/home/About';
import { Login, Register, ResetPassword } from '../features/auth/pages/Auth';
import { DEFAULT_AFTER_LOGIN } from '../features/auth/lib/redirect';

const CropPhoto = lazy(() => import('../features/scan/pages/CropPhoto'));
const PhotoConsent = lazy(() => import('../features/scan/pages/PhotoConsent'));
const Analyzing = lazy(() => import('../features/scan/pages/Analyzing'));
const Compare = lazy(() => import('../features/compare/pages/Compare'));
const DeleteData = lazy(() => import('../features/profile/pages/DeleteData'));
const UserDashboard = lazy(() => import('../features/dashboard/pages/Dashboard'));
const History = lazy(() => import('../features/history/pages/History'));
const HistoryDetail = lazy(() => import('../features/history/pages/HistoryDetail'));
const Chat = lazy(() => import('../features/chat/pages/Chat'));
const Profile = lazy(() => import('../features/profile/pages/Profile'));
const AdminLayout = lazy(() => import('../features/admin/pages/admin/AdminLayout'));
const Dashboard = lazy(() => import('../features/admin/pages/admin/Dashboard'));
const ModelMonitor = lazy(() => import('../features/admin/pages/admin/ModelMonitor'));
const ModelServer = lazy(() => import('../features/admin/pages/admin/ModelServer'));
const Users = lazy(() => import('../features/admin/pages/admin/Users'));
const Audit = lazy(() => import('../features/admin/pages/admin/Audit'));

/** Landing page for guests; signed-in users go straight to their dashboard. */
function HomeRoute() {
  const { user, ready } = useAuth();
  if (!ready) return <AppSplashLoader />;
  return user ? <Navigate to={DEFAULT_AFTER_LOGIN} replace /> : <Home />;
}

function NotFound() {
  return <div className="py-16 text-center"><h1>404</h1><p className="mt-2">Halaman tidak ditemukan.</p></div>;
}

export default function App() {
  const init = useAuth((s) => s.init);
  useEffect(() => { init(); }, [init]);

  return (
    <BrowserRouter>
      <Suspense fallback={<AppSplashLoader />}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<HomeRoute />} />
            <Route path="how-it-works" element={<HowItWorks />} />
            <Route path="scan" element={<Scan />} />
            <Route path="scan/preview" element={<PhotoPreview />} />
            <Route path="scan/crop" element={<CropPhoto />} />
            <Route path="scan/consent" element={<PhotoConsent />} />
            <Route path="scan/analyzing" element={<Analyzing />} />
            <Route path="analysis/:analysisId" element={<Result />} />
            <Route path="detect-result" element={<DetectResult />} />
            <Route path="compare" element={<RequireAuth><Compare /></RequireAuth>} />
            <Route path="about" element={<About />} />
            <Route path="login" element={<Login />} />
            <Route path="register" element={<Register />} />
            <Route path="reset-password" element={<ResetPassword />} />
            <Route path="update-password" element={<Navigate to="/reset-password" replace />} />
            <Route path="analyze" element={<Scan />} />
            <Route path="dashboard" element={<RequireAuth><UserDashboard /></RequireAuth>} />
            <Route path="history" element={<History />} />
            <Route path="history/:scanId" element={<RequireAuth><HistoryDetail /></RequireAuth>} />
            <Route path="chat" element={<Chat />} />
            <Route path="profile" element={<RequireAuth><Profile /></RequireAuth>} />
            <Route path="profile/delete-data" element={<RequireAuth><DeleteData /></RequireAuth>} />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="admin" element={<RequireAdmin><AdminLayout /></RequireAdmin>}>
            <Route index element={<Dashboard />} />
            <Route path="model" element={<ModelMonitor />} />
            <Route path="server" element={<ModelServer />} />
            <Route path="users" element={<Users />} />
            <Route path="audit" element={<Audit />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
