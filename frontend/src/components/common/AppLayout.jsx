import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  PlusCircle,
  ShieldCheck,
  SlidersHorizontal,
  Ticket,
  UserCircle,
  X
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function AppLayout() {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const userLinks = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/tickets', label: 'My Tickets', icon: Ticket },
    { to: '/tickets/new', label: 'Create Ticket', icon: PlusCircle },
    { to: '/profile', label: 'Profile', icon: UserCircle }
  ];

  const adminLinks = [
    { to: '/admin/dashboard', label: 'Admin Dashboard', icon: ShieldCheck },
    { to: '/admin/tickets', label: 'All Tickets', icon: ListChecks },
    { to: '/admin/manage', label: 'Manage Tickets', icon: SlidersHorizontal },
    { to: '/admin/activity', label: 'Activity Logs', icon: Activity },
    { to: '/profile', label: 'Profile', icon: UserCircle }
  ];

  const links = isAdmin ? adminLinks : userLinks;

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  const initials = (user?.name || 'U')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <div className="sidebar-brand">
            <span className="brand-icon">
              <Ticket size={18} />
            </span>
            <span>TicketFlow</span>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm mobile-close-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
            style={{ display: sidebarOpen ? 'inline-flex' : 'none' }}
          >
            <X size={18} />
          </button>
        </div>

        <div className="sidebar-section-label">
          {isAdmin ? 'Admin Console' : 'Support Portal'}
        </div>

        <nav className="sidebar-nav" aria-label="Primary Navigation">
          {links.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/tickets' || item.to === '/admin/tickets'}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="user-avatar">{initials}</div>
            <div className="sidebar-user-meta">
              <div className="sidebar-user-name">{user?.name}</div>
              <div className="sidebar-user-role">{user?.role} account</div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleLogout}
          >
            <LogOut size={15} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="mobile-topbar">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open navigation menu"
          >
            <Menu size={18} />
            <span>Menu</span>
          </button>
          <strong>TicketFlow</strong>
        </header>

        <main className="page-container">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
