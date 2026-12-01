import type { ReactNode } from 'react';
import { useAuth } from '../context/useAuth';
import './AdminLayout.css';

export type AdminSection = 'dashboard' | 'rooms' | 'calendar' | 'guests';

const sections: Array<{ id: AdminSection; label: string; href: string; icon: string }> = [
  { id: 'dashboard', label: 'Overview', href: '/admin/dashboard', icon: 'grid_view' },
  { id: 'rooms', label: 'Rooms', href: '/admin/rooms', icon: 'king_bed' },
  { id: 'calendar', label: 'Bookings', href: '/admin/calendar', icon: 'calendar_month' },
  { id: 'guests', label: 'Guests', href: '/admin/guests', icon: 'group' },
];

const AdminLayout = ({
  activeSection,
  children,
  topbarActions,
}: {
  activeSection: AdminSection;
  children: ReactNode;
  topbarActions?: ReactNode;
}) => {
  const { user, logout } = useAuth();
  const accountName = user?.email?.split('@')[0]?.replace(/[._-]+/g, ' ') || 'Staff member';
  const displayName = accountName
    .split(' ')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  const accountInitial = accountName.trim().charAt(0).toUpperCase() || 'S';
  const roleLabel = user?.role?.replace(/_/g, ' ') || 'Property team';
  const activeLabel = sections.find((section) => section.id === activeSection)?.label ?? 'Overview';
  const dateLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="admin-layout">
      <aside className="admin-sidebar">
        <a className="admin-brand" href="/admin/dashboard" aria-label="Maison Center dashboard">
          <span className="admin-brand-mark material-symbols-outlined" aria-hidden="true">apartment</span>
          <span className="admin-brand-copy">
            <strong>Maison Center</strong>
            <span>MANAGEMENT</span>
          </span>
        </a>

        <div className="admin-nav-label">Workspace</div>
        <nav className="admin-nav" aria-label="Main navigation">
          {sections.map((section) => (
            <a
              className={`admin-nav-link${activeSection === section.id ? ' is-active' : ''}`}
              href={section.href}
              aria-current={activeSection === section.id ? 'page' : undefined}
              key={section.id}
            >
              <span className="material-symbols-outlined" aria-hidden="true">{section.icon}</span>
              <span>{section.label}</span>
            </a>
          ))}
        </nav>

        <div className="admin-sidebar-footer">
          <div className="admin-sidebar-user">
            <span className="admin-avatar" aria-hidden="true">{accountInitial}</span>
            <span className="admin-sidebar-user-copy">
              <strong>{displayName}</strong>
              <span>{roleLabel}</span>
            </span>
          </div>
          <button className="admin-signout" onClick={logout} type="button">
            <span className="material-symbols-outlined" aria-hidden="true">logout</span>
            Sign out
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div className="admin-breadcrumb">
            <span>Maison Center</span>
            <span className="material-symbols-outlined" aria-hidden="true">chevron_right</span>
            <strong>{activeLabel}</strong>
          </div>
          <div className="admin-topbar-actions">
            <span className="admin-topbar-date">{dateLabel}</span>
            {topbarActions}
            <button className="admin-mobile-signout" onClick={logout} type="button">
              <span className="material-symbols-outlined" aria-hidden="true">logout</span>
              <span>Sign out</span>
            </button>
          </div>
        </header>
        <div className="admin-page-content">{children}</div>
      </div>
    </div>
  );
};

export default AdminLayout;
