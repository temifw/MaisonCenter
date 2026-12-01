import { useEffect, useRef, useState } from 'react';
import AdminLayout from '../components/AdminLayout';
import { hotelService, type Booking, type Guest } from '../services/hotelService';
import './GuestDirectory.css';

const formatDate = (value?: string) => {
  if (!value) return '—';
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const csvCell = (value: string) => {
  // Spreadsheet formula-injection guard: if the first visible character
  // (ignoring leading control chars/spaces) starts a formula, prefix '.
  const firstVisible = Array.from(value).find((ch) => ch.charCodeAt(0) > 0x20);
  const safeValue = firstVisible && '=+-@'.includes(firstVisible) ? `'${value}` : value;
  return `"${safeValue.replace(/"/g, '""')}"`;
};

const GuestDirectory = () => {
  const [guests, setGuests] = useState<Guest[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedGuest, setSelectedGuest] = useState<Guest | null>(null);
  const [guestBookings, setGuestBookings] = useState<Booking[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: show loading/reset state when the request inputs change
    setLoading(true);
    setLoadError(false);
    const timer = window.setTimeout(() => {
      hotelService
        .getGuests(search.trim())
        .then((response) => {
          if (isCurrent) setGuests(response.data);
        })
        .catch(() => {
          if (isCurrent) {
            setGuests([]);
            setLoadError(true);
          }
        })
        .finally(() => {
          if (isCurrent) setLoading(false);
        });
    }, 250);

    return () => {
      isCurrent = false;
      window.clearTimeout(timer);
    };
  }, [search, refreshKey]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (selectedGuest && dialog && !dialog.open) dialog.showModal();
    if (!selectedGuest && dialog?.open) dialog.close();
  }, [selectedGuest]);

  useEffect(() => {
    if (!selectedGuest) return undefined;
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: show loading/reset state when the request inputs change
    setHistoryLoading(true);
    setHistoryError(false);
    setGuestBookings([]);
    hotelService
      .getGuestBookings(selectedGuest.id)
      .then((response) => {
        if (isCurrent) setGuestBookings(response.data);
      })
      .catch(() => {
        if (isCurrent) setHistoryError(true);
      })
      .finally(() => {
        if (isCurrent) setHistoryLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [selectedGuest]);

  const exportGuests = () => {
    const rows = [
      ['Name', 'Email', 'Phone', 'Added'],
      ...guests.map((guest) => [guest.full_name, guest.email ?? '', guest.phone ?? '', guest.created_at ?? '']),
    ];
    const contents = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([contents], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `guest-directory-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const visibleLabel = loading
    ? 'Searching guests…'
    : `${guests.length.toLocaleString()} matching guest${guests.length === 1 ? '' : 's'}`;

  return (
    <AdminLayout
      activeSection="guests"
      topbarActions={(
        <button
          className={`admin-refresh-button${loading ? ' is-refreshing' : ''}`}
          onClick={() => {
            setLoading(true);
            setRefreshKey((key) => key + 1);
          }}
          type="button"
          aria-label={loading ? 'Loading guests' : 'Refresh guests'}
          title={loading ? 'Loading guests' : 'Refresh guests'}
          aria-busy={loading}
          disabled={loading}
        >
          <span className="material-symbols-outlined" aria-hidden="true">refresh</span>
        </button>
      )}
    >
      <main className="guests-page">
        <section className="guests-page-heading">
          <div>
            <p className="guests-eyebrow">PROPERTY OPERATIONS</p>
            <h1>Guest directory</h1>
            <p>Search guest contact details and review their booking history.</p>
          </div>
          <a className="guests-primary-action" href="/admin/new-booking">
            <span className="material-symbols-outlined" aria-hidden="true">add</span>
            Create booking
          </a>
        </section>

        {loadError && (
          <div className="guests-notice" role="status">
            <span className="material-symbols-outlined" aria-hidden="true">wifi_off</span>
            <span>Guest records could not be loaded. Try searching again.</span>
            <button onClick={() => setRefreshKey((key) => key + 1)} type="button">Retry</button>
          </div>
        )}

        <section className="guests-directory-panel">
          <div className="guests-directory-toolbar">
            <label className="guests-search">
              <span className="material-symbols-outlined" aria-hidden="true">search</span>
              <input
                aria-label="Search guests by name, email, or phone"
                placeholder="Search name, email, or phone"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              {search && (
                <button onClick={() => setSearch('')} type="button" aria-label="Clear guest search">
                  <span className="material-symbols-outlined" aria-hidden="true">close</span>
                </button>
              )}
            </label>
            <div className="guests-directory-actions">
              <span className="guests-result-count" aria-live="polite">{visibleLabel}</span>
              <button className="guests-export-button" onClick={exportGuests} type="button" disabled={loading || loadError || guests.length === 0}>
                <span className="material-symbols-outlined" aria-hidden="true">download</span>
                Export CSV
              </button>
            </div>
          </div>

          <div className="guests-table-wrap">
            <table className="guests-table">
              <thead>
                <tr>
                  <th scope="col">Guest</th>
                  <th scope="col">Email</th>
                  <th scope="col">Phone</th>
                  <th scope="col">Added</th>
                  <th scope="col"><span className="guests-sr-only">Booking history</span></th>
                </tr>
              </thead>
              <tbody>
                {loading && <tr><td className="guests-table-message" colSpan={5}>Loading guest records…</td></tr>}
                {!loading && guests.length === 0 && (
                  <tr>
                    <td className="guests-table-message" colSpan={5}>
                      <span className="material-symbols-outlined" aria-hidden="true">person_search</span>
                      <strong>{loadError ? 'Guest directory unavailable' : search ? 'No guests match your search' : 'No guest records yet'}</strong>
                      <small>{loadError ? 'Try again in a moment.' : search ? 'Try a different name, email, or phone number.' : 'Guests appear here when a booking is created.'}</small>
                    </td>
                  </tr>
                )}
                {!loading && guests.map((guest) => {
                  const initials = guest.full_name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
                  return (
                    <tr key={guest.id}>
                      <td>
                        <div className="guests-name-cell">
                          <span className="guests-avatar" aria-hidden="true">{initials || '?'}</span>
                          <strong>{guest.full_name}</strong>
                        </div>
                      </td>
                      <td>{guest.email ? <a className="guests-contact-link" href={`mailto:${guest.email}`}>{guest.email}</a> : <span className="guests-unavailable">—</span>}</td>
                      <td>{guest.phone ? <a className="guests-contact-link" href={`tel:${guest.phone}`}>{guest.phone}</a> : <span className="guests-unavailable">—</span>}</td>
                      <td className="guests-added-date">{formatDate(guest.created_at)}</td>
                      <td className="guests-row-action-cell">
                        <button className="guests-history-button" onClick={() => setSelectedGuest(guest)} type="button">
                          Booking history
                          <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <dialog
          className="guests-history-dialog"
          ref={dialogRef}
          aria-labelledby="guest-history-title"
          onClose={() => setSelectedGuest(null)}
          onClick={(event) => {
            if (event.target === event.currentTarget) event.currentTarget.close();
          }}
        >
          {selectedGuest && (
            <>
              <div className="guests-dialog-heading">
                <div>
                  <p className="guests-eyebrow">GUEST PROFILE</p>
                  <h2 id="guest-history-title">{selectedGuest.full_name}</h2>
                </div>
                <button className="guests-dialog-close" onClick={() => dialogRef.current?.close()} type="button" aria-label="Close guest history">
                  <span className="material-symbols-outlined" aria-hidden="true">close</span>
                </button>
              </div>
              <div className="guests-dialog-contact">
                {selectedGuest.email && <a href={`mailto:${selectedGuest.email}`}><span className="material-symbols-outlined" aria-hidden="true">mail</span>{selectedGuest.email}</a>}
                {selectedGuest.phone && <a href={`tel:${selectedGuest.phone}`}><span className="material-symbols-outlined" aria-hidden="true">call</span>{selectedGuest.phone}</a>}
                <span><span className="material-symbols-outlined" aria-hidden="true">person_add</span>Added {formatDate(selectedGuest.created_at)}</span>
              </div>
              <div className="guests-dialog-section-heading">
                <h3>Booking history</h3>
                {!historyLoading && !historyError && <span>{guestBookings.length} stay{guestBookings.length === 1 ? '' : 's'}</span>}
              </div>
              <div className="guests-history-list" aria-busy={historyLoading}>
                {historyLoading && <p className="guests-history-message">Loading booking history…</p>}
                {historyError && <p className="guests-history-message">Booking history is unavailable right now.</p>}
                {!historyLoading && !historyError && guestBookings.length === 0 && <p className="guests-history-message">No bookings found for this guest.</p>}
                {!historyLoading && !historyError && guestBookings.map((booking) => (
                  <article className="guests-history-item" key={booking.id}>
                    <span className="guests-history-room material-symbols-outlined" aria-hidden="true">king_bed</span>
                    <div>
                      <strong>Room {booking.rooms?.room_number ?? '—'} <span>{booking.rooms?.room_types?.name ?? ''}</span></strong>
                      <small>{formatDate(booking.check_in)} – {formatDate(booking.check_out)}</small>
                    </div>
                    <span className={`guests-history-status guests-history-status--${booking.status}`}>{booking.status.replace(/_/g, ' ')}</span>
                  </article>
                ))}
              </div>
            </>
          )}
        </dialog>
      </main>
    </AdminLayout>
  );
};

export default GuestDirectory;
