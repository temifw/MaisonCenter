import { useEffect, useState } from 'react';
import { useAuth } from '../context/useAuth';
import { hotelService, type Booking, type DashboardStats } from '../services/hotelService';
import './Dashboard.css';

type MetricCardProps = {
  icon: string;
  label: string;
  value: string | number;
  detail: string;
  tone: 'blue' | 'green' | 'amber' | 'violet';
  loading: boolean;
};

const MetricCard = ({ icon, label, value, detail, tone, loading }: MetricCardProps) => (
  <article className={`dashboard-metric dashboard-metric--${tone}`}>
    <div className="dashboard-metric-top">
      <span className="dashboard-metric-icon material-symbols-outlined" aria-hidden="true">{icon}</span>
      <span className="dashboard-metric-label">{label}</span>
    </div>
    <p className="dashboard-metric-value">{loading ? '—' : value}</p>
    <p className="dashboard-metric-detail">{loading ? 'Loading live data…' : detail}</p>
  </article>
);

const localDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatShortDate = (value: string) => {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
};

const formatStatus = (status: string) => status.replace(/_/g, ' ');

const Dashboard = () => {
  const { user, logout } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoadError, setHasLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const now = new Date();
  const todayKey = localDateKey(now);
  const dateLabel = now.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const accountName = user?.email?.split('@')[0]?.replace(/[._-]+/g, ' ') || 'Staff member';
  const accountInitial = accountName.trim().charAt(0).toUpperCase() || 'S';
  const roleLabel = user?.role?.replace(/_/g, ' ') || 'Property team';

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: show loading/reset state when the request inputs change
    setLoading(true);

    Promise.allSettled([
      hotelService.getDashboard().then((response) => response.data),
      hotelService.getCalendar(todayKey, todayKey).then((response) => response.data),
    ]).then(([statsResult, bookingsResult]) => {
      if (!isCurrent) return;

      if (statsResult.status === 'fulfilled') {
        setStats(statsResult.value);
      } else {
        setStats(null);
      }

      if (bookingsResult.status === 'fulfilled') {
        setBookings(bookingsResult.value);
      } else {
        setBookings([]);
      }

      setHasLoadError(statsResult.status === 'rejected' || bookingsResult.status === 'rejected');
      setLoading(false);
    });

    return () => {
      isCurrent = false;
    };
  }, [reloadKey, todayKey]);

  const totalRooms = stats?.rooms.total ?? 0;
  const occupiedRooms = stats?.rooms.byStatus.occupied ?? 0;
  const availableRooms = stats?.rooms.byStatus.available ?? 0;
  const occupancyRate = totalRooms ? Math.round((occupiedRooms / totalRooms) * 100) : 0;
  const roomStatuses = [
    { label: 'Available', count: availableRooms, tone: 'available' },
    { label: 'Occupied', count: occupiedRooms, tone: 'occupied' },
    { label: 'Needs cleaning', count: stats?.rooms.byStatus.cleaning ?? 0, tone: 'cleaning' },
    { label: 'Maintenance', count: stats?.rooms.byStatus.maintenance ?? 0, tone: 'maintenance' },
  ];
  const displayName = accountName
    .split(' ')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

  return (
    <div className="dashboard">
      <aside className="dashboard-sidebar">
        <a className="dashboard-brand" href="/admin/dashboard" aria-label="Maison Center dashboard">
          <span className="dashboard-brand-mark material-symbols-outlined" aria-hidden="true">apartment</span>
          <span className="dashboard-brand-copy">
            <strong>Maison Center</strong>
            <span>MANAGEMENT</span>
          </span>
        </a>

        <div className="dashboard-nav-label">Workspace</div>
        <nav className="dashboard-nav" aria-label="Main navigation">
          <a className="dashboard-nav-link is-active" href="/admin/dashboard" aria-current="page">
            <span className="material-symbols-outlined" aria-hidden="true">grid_view</span>
            <span>Overview</span>
          </a>
          <a className="dashboard-nav-link" href="/admin/rooms">
            <span className="material-symbols-outlined" aria-hidden="true">king_bed</span>
            <span>Rooms</span>
          </a>
          <a className="dashboard-nav-link" href="/admin/calendar">
            <span className="material-symbols-outlined" aria-hidden="true">calendar_month</span>
            <span>Bookings</span>
          </a>
          <a className="dashboard-nav-link" href="/admin/guests">
            <span className="material-symbols-outlined" aria-hidden="true">group</span>
            <span>Guests</span>
          </a>
        </nav>

        <div className="dashboard-sidebar-footer">
          <div className="dashboard-sidebar-user">
            <span className="dashboard-avatar" aria-hidden="true">{accountInitial}</span>
            <span className="dashboard-sidebar-user-copy">
              <strong>{displayName}</strong>
              <span>{roleLabel}</span>
            </span>
          </div>
          <button className="dashboard-signout" onClick={logout} type="button">
            <span className="material-symbols-outlined" aria-hidden="true">logout</span>
            Sign out
          </button>
        </div>
      </aside>

      <div className="dashboard-main">
        <header className="dashboard-topbar">
          <div className="dashboard-breadcrumb">
            <span>Maison Center</span>
            <span className="material-symbols-outlined" aria-hidden="true">chevron_right</span>
            <strong>Overview</strong>
          </div>
          <div className="dashboard-topbar-actions">
            <span className="dashboard-topbar-date">{dateLabel}</span>
            <button
              className={`dashboard-icon-button${loading ? ' is-refreshing' : ''}`}
              onClick={() => {
                setLoading(true);
                setReloadKey((key) => key + 1);
              }}
              type="button"
              aria-label={loading ? 'Loading dashboard data' : 'Refresh dashboard data'}
              title={loading ? 'Loading dashboard data' : 'Refresh dashboard data'}
              aria-busy={loading}
              disabled={loading}
            >
              <span className="material-symbols-outlined" aria-hidden="true">refresh</span>
            </button>
            <button className="dashboard-mobile-signout" onClick={logout} type="button">
              <span className="material-symbols-outlined" aria-hidden="true">logout</span>
              <span>Sign out</span>
            </button>
          </div>
        </header>

        <main className="dashboard-content">
          <section className="dashboard-page-heading">
            <div>
              <p className="dashboard-eyebrow">PROPERTY OPERATIONS</p>
              <h1>Property overview</h1>
              <p className="dashboard-page-subtitle">Here’s what’s happening today, {dateLabel}.</p>
            </div>
            <a className="dashboard-primary-action" href="/admin/new-booking">
              <span className="material-symbols-outlined" aria-hidden="true">add</span>
              <span>New booking</span>
            </a>
          </section>

          {hasLoadError && (
            <div className="dashboard-load-notice" role="status">
              <span className="material-symbols-outlined" aria-hidden="true">wifi_off</span>
              <span>Some live data could not be loaded.</span>
              <button onClick={() => setReloadKey((key) => key + 1)} type="button">Try again</button>
            </div>
          )}

          <section className="dashboard-metrics" aria-label="Today's key figures" aria-busy={loading}>
            <MetricCard
              icon="donut_large"
              label="Occupancy"
              value={stats ? `${occupancyRate}%` : '—'}
              detail={stats ? `${occupiedRooms} of ${totalRooms} rooms occupied` : 'Room occupancy today'}
              tone="blue"
              loading={loading}
            />
            <MetricCard
              icon="login"
              label="Arrivals today"
              value={stats?.arrivalsToday ?? '—'}
              detail="Expected check-ins"
              tone="green"
              loading={loading}
            />
            <MetricCard
              icon="logout"
              label="Departures today"
              value={stats?.departuresToday ?? '—'}
              detail="Scheduled check-outs"
              tone="amber"
              loading={loading}
            />
            <MetricCard
              icon="hotel"
              label="Currently in house"
              value={stats?.inHouse ?? '—'}
              detail="Checked-in bookings"
              tone="violet"
              loading={loading}
            />
          </section>

          <section className="dashboard-overview-grid">
            <article className="dashboard-panel dashboard-bookings-panel">
              <div className="dashboard-panel-heading">
                <div>
                  <h2>Bookings today</h2>
                  <p>Arrivals, departures and stays active today</p>
                </div>
                <a className="dashboard-text-link" href="/admin/calendar">
                  Open calendar
                  <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
                </a>
              </div>

              <div className="dashboard-table-wrap">
                <table className="dashboard-table">
                  <thead>
                    <tr>
                      <th scope="col">Room</th>
                      <th scope="col">Guest</th>
                      <th scope="col">Stay</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && (
                      <tr><td className="dashboard-table-message" colSpan={4}>Loading today’s bookings…</td></tr>
                    )}
                    {!loading && bookings.length === 0 && (
                      <tr>
                        <td className="dashboard-table-message" colSpan={4}>
                          {hasLoadError ? 'Bookings are unavailable right now.' : 'No bookings scheduled for today.'}
                        </td>
                      </tr>
                    )}
                    {!loading && bookings.slice(0, 6).map((booking) => (
                      <tr key={booking.id}>
                        <td><span className="dashboard-room-number">{booking.rooms?.room_number ?? '—'}</span></td>
                        <td>
                          <span className="dashboard-guest-name">{booking.guests?.full_name ?? 'Guest'}</span>
                          {booking.guests?.phone && <span className="dashboard-guest-phone">{booking.guests.phone}</span>}
                        </td>
                        <td className="dashboard-stay-dates">
                          {formatShortDate(booking.check_in)} <span>to</span> {formatShortDate(booking.check_out)}
                        </td>
                        <td>
                          <span className={`dashboard-status dashboard-status--${booking.status}`}>
                            <span aria-hidden="true" />
                            {formatStatus(booking.status)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!loading && bookings.length > 6 && (
                <a className="dashboard-table-footer" href="/admin/calendar">
                  View all {bookings.length} bookings
                  <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
                </a>
              )}
            </article>

            <div className="dashboard-side-panels">
              <article className="dashboard-panel dashboard-room-panel">
                <div className="dashboard-panel-heading">
                  <div>
                    <h2>Room status</h2>
                    <p>{loading ? 'Loading room inventory…' : `${totalRooms} rooms in total`}</p>
                  </div>
                  <a className="dashboard-panel-icon-link" href="/admin/rooms" aria-label="Manage rooms" title="Manage rooms">
                    <span className="material-symbols-outlined" aria-hidden="true">arrow_outward</span>
                  </a>
                </div>

                {stats && totalRooms > 0 ? (
                  <>
                    <div
                      className="dashboard-room-bar"
                      role="img"
                      aria-label={roomStatuses.map((room) => `${room.count} ${room.label.toLowerCase()}`).join(', ')}
                    >
                      {roomStatuses.filter((room) => room.count > 0).map((room) => (
                        <span
                          className={`dashboard-room-bar-segment dashboard-room-bar-segment--${room.tone}`}
                          key={room.tone}
                          style={{ width: `${(room.count / totalRooms) * 100}%` }}
                        />
                      ))}
                    </div>
                    <div className="dashboard-room-legend">
                      {roomStatuses.map((room) => (
                        <div className="dashboard-room-legend-row" key={room.tone}>
                          <span className={`dashboard-room-dot dashboard-room-dot--${room.tone}`} aria-hidden="true" />
                          <span>{room.label}</span>
                          <strong>{room.count}</strong>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="dashboard-empty-room-status">
                    {loading ? 'Room status will appear here.' : hasLoadError ? 'Room status is unavailable.' : 'Add rooms to see your inventory breakdown.'}
                  </p>
                )}
              </article>

              <article className="dashboard-panel dashboard-quick-panel">
                <h2>Quick access</h2>
                <a className="dashboard-quick-link" href="/admin/new-booking">
                  <span className="dashboard-quick-icon dashboard-quick-icon--blue material-symbols-outlined" aria-hidden="true">add_circle</span>
                  <span><strong>Create a booking</strong><small>Reserve a room for a guest</small></span>
                  <span className="material-symbols-outlined dashboard-quick-arrow" aria-hidden="true">arrow_forward</span>
                </a>
                <a className="dashboard-quick-link" href="/admin/rooms">
                  <span className="dashboard-quick-icon dashboard-quick-icon--green material-symbols-outlined" aria-hidden="true">bed</span>
                  <span><strong>Manage rooms</strong><small>Review room availability</small></span>
                  <span className="material-symbols-outlined dashboard-quick-arrow" aria-hidden="true">arrow_forward</span>
                </a>
                <a className="dashboard-quick-link" href="/admin/guests">
                  <span className="dashboard-quick-icon dashboard-quick-icon--amber material-symbols-outlined" aria-hidden="true">group</span>
                  <span><strong>Guest directory</strong><small>Find guest details</small></span>
                  <span className="material-symbols-outlined dashboard-quick-arrow" aria-hidden="true">arrow_forward</span>
                </a>
              </article>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
};

export default Dashboard;
