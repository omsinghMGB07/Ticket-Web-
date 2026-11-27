import { Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './components/common/AppLayout';
import ProtectedRoute from './components/common/ProtectedRoute';
import { useAuth } from './context/AuthContext';
import CreateTicketPage from './pages/CreateTicketPage';
import LoginPage from './pages/LoginPage';
import MyTicketsPage from './pages/MyTicketsPage';
import ProfilePage from './pages/ProfilePage';
import RegisterPage from './pages/RegisterPage';
import TicketDetailPage from './pages/TicketDetailPage';
import UserDashboardPage from './pages/UserDashboardPage';
import ActivityLogsPage from './pages/admin/ActivityLogsPage';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminTicketDetailPage from './pages/admin/AdminTicketDetailPage';
import AllTicketsPage from './pages/admin/AllTicketsPage';
import ManageTicketsPage from './pages/admin/ManageTicketsPage';

function HomeRedirect() {
  const { isAuthenticated, isAdmin, initializing } = useAuth();
  if (initializing) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <Navigate to={isAdmin ? '/admin/dashboard' : '/dashboard'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      {/* User-only routes */}
      <Route element={<ProtectedRoute allowedRoles={['user']} />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<UserDashboardPage />} />
          <Route path="/tickets" element={<MyTicketsPage />} />
          <Route path="/tickets/new" element={<CreateTicketPage />} />
          <Route path="/tickets/:id" element={<TicketDetailPage />} />
        </Route>
      </Route>

      {/* Admin-only routes */}
      <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
        <Route element={<AppLayout />}>
          <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
          <Route path="/admin/tickets" element={<AllTicketsPage />} />
          <Route path="/admin/manage" element={<ManageTicketsPage />} />
          <Route path="/admin/tickets/:id" element={<AdminTicketDetailPage />} />
          <Route path="/admin/activity" element={<ActivityLogsPage />} />
        </Route>
      </Route>

      {/* Shared authenticated routes */}
      <Route element={<ProtectedRoute allowedRoles={['user', 'admin']} />}>
        <Route element={<AppLayout />}>
          <Route path="/profile" element={<ProfilePage />} />
        </Route>
      </Route>

      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  );
}
