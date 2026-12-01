import { useEffect, useMemo, useState } from 'react';
import AdminLayout from '../components/AdminLayout';
import { hotelService, type Booking } from '../services/hotelService';
import './BookingCalendar.css';

type BookingFilter = 'all' | 'confirmed' | 'pending' | 'checked_in';

const FILTERS: Array<{ id: BookingFilter; label: string }> = [
  { id: 'all', label: 'All bookings' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'pending', label: 'Pending' },
  { id: 'checked_in', label: 'Checked in' },
];

const dateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const dateFromKey = (key: string) => {
  const [year, month, day] = key.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
};

const daysBetween = (from: string, to: string) =>
  Math.round((dateFromKey(to).getTime() - dateFromKey(from).getTime()) / 86_400_000);

const formatShortDate = (key: string) => dateFromKey(key).toLocaleDateString(undefined, {
  month: 'short',
  day: 'numeric',
});

const formatStatus = (status: string) => status.replace(/_/g, ' ');

const BookingCalendar = () => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState<BookingFilter>('all');
  const [anchor, setAnchor] = useState(() => new Date());
  const [refreshKey, setRefreshKey] = useState(0);

  const weekDays = useMemo(() => {
    const monday = new Date(anchor);
    const offset = (anchor.getDay() + 6) % 7;
    monday.setDate(anchor.getDate() - offset);
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + index);
      return date;
    });
  }, [anchor]);

  const weekStart = dateKey(weekDays[0]);
  const weekEnd = dateKey(weekDays[6]);
  const todayKey = dateKey(new Date());
  const weekLabel = `${weekDays[0].toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${weekDays[6].toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: show loading/reset state when the request inputs change
    setLoading(true);
    setLoadError(false);
    hotelService
      .getCalendar(weekStart, weekEnd)
      .then((response) => {
        if (isCurrent) setBookings(response.data);
      })
      .catch(() => {
        if (isCurrent) {
          setBookings([]);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [weekStart, weekEnd, refreshKey]);

  const shiftWeeks = (weeks: number) => setAnchor((current) => {
    const next = new Date(current);
    next.setDate(current.getDate() + weeks * 7);
    return next;
  });
  const visibleBookings = filter === 'all' ? bookings : bookings.filter((booking) => booking.status === filter);
  const arrivals = bookings.filter((booking) => booking.check_in >= weekStart && booking.check_in <= weekEnd).length;
  const departures = bookings.filter((booking) => booking.check_out >= weekStart && booking.check_out <= weekEnd).length;
  const filterCounts = FILTERS.reduce<Record<BookingFilter, number>>((counts, option) => {
    counts[option.id] = option.id === 'all' ? bookings.length : bookings.filter((booking) => booking.status === option.id).length;
    return counts;
  }, { all: 0, confirmed: 0, pending: 0, checked_in: 0 });

  const bookingPosition = (booking: Booking) => {
    const firstDay = Math.max(0, daysBetween(weekStart, booking.check_in));
    const lastDay = Math.min(7, daysBetween(weekStart, booking.check_out));
    const endDay = Math.max(firstDay + 1, lastDay);
    return { gridColumn: `${firstDay + 1} / ${endDay + 1}` };
  };

  const bookingDuration = (booking: Booking) => Math.max(1, daysBetween(booking.check_in, booking.check_out));

  return (
    <AdminLayout
      activeSection="calendar"
      topbarActions={(
        <button
          className={`admin-refresh-button${loading ? ' is-refreshing' : ''}`}
          onClick={() => {
            setLoading(true);
            setRefreshKey((key) => key + 1);
          }}
          type="button"
          aria-label={loading ? 'Loading bookings' : 'Refresh bookings'}
          title={loading ? 'Loading bookings' : 'Refresh bookings'}
          aria-busy={loading}
          disabled={loading}
        >
          <span className="material-symbols-outlined" aria-hidden="true">refresh</span>
        </button>
      )}
    >
      <main className="calendar-page">
        <section className="calendar-page-heading">
          <div>
            <p className="calendar-eyebrow">PROPERTY OPERATIONS</p>
            <h1>Booking calendar</h1>
            <p>Track arrivals, departures, and stays across the week.</p>
          </div>
          <a className="calendar-primary-action" href="/admin/new-booking">
            <span className="material-symbols-outlined" aria-hidden="true">add</span>
            New booking
          </a>
        </section>

        {loadError && (
          <div className="calendar-notice" role="status">
            <span className="material-symbols-outlined" aria-hidden="true">wifi_off</span>
            <span>Bookings for this week could not be loaded.</span>
            <button onClick={() => setRefreshKey((key) => key + 1)} type="button">Try again</button>
          </div>
        )}

        <section className="calendar-summary" aria-label="Bookings summary" aria-busy={loading}>
          <div><span>Week shown</span><strong>{weekLabel}</strong></div>
          <div><span>Active bookings</span><strong>{loading ? '—' : bookings.length}</strong></div>
          <div><span>Arrivals</span><strong>{loading ? '—' : arrivals}</strong></div>
          <div><span>Departures</span><strong>{loading ? '—' : departures}</strong></div>
        </section>

        <section className="calendar-panel">
          <div className="calendar-toolbar">
            <div className="calendar-week-navigation">
              <button className="calendar-today-button" onClick={() => setAnchor(new Date())} type="button">Today</button>
              <div className="calendar-week-stepper" aria-label="Change week">
                <button onClick={() => shiftWeeks(-1)} aria-label="Previous week" type="button">
                  <span className="material-symbols-outlined" aria-hidden="true">chevron_left</span>
                </button>
                <button onClick={() => shiftWeeks(1)} aria-label="Next week" type="button">
                  <span className="material-symbols-outlined" aria-hidden="true">chevron_right</span>
                </button>
              </div>
              <strong className="calendar-toolbar-week">{weekLabel}</strong>
            </div>
            <div className="calendar-legend" aria-label="Booking status filter">
              {FILTERS.map((option) => (
                <button
                  className={`calendar-filter${filter === option.id ? ' is-selected' : ''}${option.id !== 'all' ? ` calendar-filter--${option.id}` : ''}`}
                  key={option.id}
                  onClick={() => setFilter(option.id)}
                  type="button"
                  aria-pressed={filter === option.id}
                >
                  {option.id !== 'all' && <span className="calendar-status-dot" aria-hidden="true" />}
                  {option.label}<span className="calendar-filter-count">{loading ? '—' : filterCounts[option.id]}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="calendar-grid-scroll">
            <div className="calendar-grid">
              <div className="calendar-grid-header">
                <div className="calendar-room-column-heading">Reservation</div>
                <div className="calendar-day-headings">
                  {weekDays.map((day) => {
                    const key = dateKey(day);
                    const isToday = key === todayKey;
                    return (
                      <div className={`calendar-day-heading${isToday ? ' is-today' : ''}`} key={key}>
                        <span>{day.toLocaleDateString(undefined, { weekday: 'short' })}</span>
                        <strong>{day.getDate()}</strong>
                        {isToday && <small>Today</small>}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="calendar-grid-body" aria-busy={loading}>
                {loading && <div className="calendar-grid-message">Loading bookings…</div>}
                {!loading && visibleBookings.length === 0 && (
                  <div className="calendar-grid-message">
                    <span className="material-symbols-outlined" aria-hidden="true">event_busy</span>
                    <strong>{loadError ? 'Bookings are unavailable' : filter === 'all' ? 'No bookings this week' : `No ${formatStatus(filter)} bookings this week`}</strong>
                    <span>{loadError ? 'Refresh to try loading the schedule again.' : 'Try another week or change the status filter.'}</span>
                  </div>
                )}
                {!loading && visibleBookings.map((booking) => {
                  const nights = bookingDuration(booking);
                  const roomNumber = booking.rooms?.room_number ?? 'Unassigned room';
                  const guestName = booking.guests?.full_name ?? 'Guest';
                  return (
                    <div className="calendar-booking-row" key={booking.id}>
                      <div className="calendar-booking-identity">
                        <strong>{guestName}</strong>
                        <span>Room {roomNumber}</span>
                        {booking.source && <small>{booking.source.replace(/_/g, ' ')}</small>}
                      </div>
                      <div className="calendar-booking-track">
                        {weekDays.map((day, index) => (
                          <span
                            className={`calendar-track-cell${dateKey(day) === todayKey ? ' is-today' : ''}`}
                            key={dateKey(day)}
                            style={{ gridColumn: index + 1, gridRow: 1 }}
                          />
                        ))}
                        <a
                          className={`calendar-booking-bar calendar-booking-bar--${booking.status}`}
                          href={`/admin/booking-detail?id=${encodeURIComponent(booking.id)}`}
                          style={bookingPosition(booking)}
                          title={`${guestName} · ${roomNumber} · ${formatShortDate(booking.check_in)} to ${formatShortDate(booking.check_out)}`}
                          aria-label={`View booking details for ${guestName}, ${roomNumber}, ${formatShortDate(booking.check_in)} to ${formatShortDate(booking.check_out)}`}
                        >
                          <strong>{guestName}</strong>
                          <span>{formatShortDate(booking.check_in)} – {formatShortDate(booking.check_out)} · {nights} night{nights === 1 ? '' : 's'}</span>
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="calendar-grid-footer">
                <span>Reservations shown include stays that overlap this week.</span>
                <strong>{bookings.length} active booking{bookings.length === 1 ? '' : 's'}</strong>
              </div>
            </div>
          </div>
        </section>
      </main>
    </AdminLayout>
  );
};

export default BookingCalendar;
