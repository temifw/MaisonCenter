import { useEffect, useState } from 'react';
import AdminLayout from '../components/AdminLayout';
import BookingEditForm from '../components/BookingEditForm';
import { hotelService, type Booking } from '../services/hotelService';
import { apiErrorMessage } from '../services/http';
import './BookingDetail.css';

const formatDate = (value?: string) => {
  if (!value) return '—';
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
};

const formatDateTime = (value?: string) => {
  if (!value) return '—';
  return new Date(value).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

const formatLabel = (value?: string) => value
  ? value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
  : '—';

// Match the API: stays that haven't started can be cancelled; staff can
// also edit a stay in progress (e.g. to extend it).
const CANCELLABLE = ['pending', 'confirmed'];
const EDITABLE = ['pending', 'confirmed', 'checked_in'];

const BookingDetail = () => {
  const bookingId = new URLSearchParams(window.location.search).get('id');
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    if (!bookingId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: show loading/reset state when the request inputs change
      setError('This page needs a booking reference. Return to the calendar and select a booking.');
      setLoading(false);
      return () => { isCurrent = false; };
    }

    setLoading(true);
    setError(null);
    hotelService.getBooking(bookingId)
      .then((response) => {
        if (isCurrent) setBooking(response.data);
      })
      .catch((requestError) => {
        if (isCurrent) {
          setError(apiErrorMessage(requestError, 'Booking details could not be loaded.'));
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => { isCurrent = false; };
  }, [bookingId]);

  const nights = booking
    ? Math.max(0, Math.round((new Date(`${booking.check_out}T00:00:00`).getTime() - new Date(`${booking.check_in}T00:00:00`).getTime()) / 86_400_000))
    : 0;
  const canCancel = Boolean(booking && CANCELLABLE.includes(booking.status));
  const canEdit = Boolean(booking && EDITABLE.includes(booking.status));

  const handleCancel = async () => {
    if (!booking) return;
    setCancelling(true);
    setCancelError(null);
    try {
      const { data } = await hotelService.cancelBooking(booking.id);
      setBooking((current) => (current ? { ...current, ...data.booking } : data.booking));
      setConfirmingCancel(false);
      const email = booking.guests?.email;
      setNotice(
        data.email_sent && email
          ? `Booking cancelled. A cancellation email is on its way to ${email}.`
          : email
            ? 'Booking cancelled. Email is not set up, so the guest was not notified. Contact them directly.'
            : 'Booking cancelled. This booking has no email address, so the guest was not notified.',
      );
    } catch (requestError) {
      setCancelError(apiErrorMessage(requestError, 'The booking could not be cancelled. Please try again.'));
    } finally {
      setCancelling(false);
    }
  };

  const statusClass = booking?.status.toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'unknown';

  return (
    <AdminLayout activeSection="calendar">
      <main className="booking-detail-page">
        <a className="booking-detail-back" href="/admin/calendar">
          <span className="material-symbols-outlined" aria-hidden="true">arrow_back</span>
          Back to calendar
        </a>

        <section className="booking-detail-heading">
          <div>
            <p className="booking-detail-eyebrow">PROPERTY OPERATIONS</p>
            <h1>Booking details</h1>
            <p>Review the stay, guest, and reservation information.</p>
          </div>
          {booking && (
            <span className={`booking-detail-status booking-detail-status--${statusClass}`}>
              {formatLabel(booking.status)}
            </span>
          )}
        </section>

        {notice && (
          <div className="booking-detail-notice" role="status" aria-live="polite">
            <span className="material-symbols-outlined" aria-hidden="true">check_circle</span>
            {notice}
          </div>
        )}

        {loading && (
          <div className="booking-detail-state" role="status" aria-live="polite">
            <span className="material-symbols-outlined" aria-hidden="true">hourglass_top</span>
            Loading booking details…
          </div>
        )}

        {!loading && error && (
          <div className="booking-detail-state booking-detail-state--error" role="alert">
            <span className="material-symbols-outlined" aria-hidden="true">event_busy</span>
            <strong>{error}</strong>
            <a href="/admin/calendar">Return to calendar</a>
          </div>
        )}

        {!loading && booking && (
          <div className="booking-detail-grid">
            <div className="booking-detail-main">
              {editing ? (
                <BookingEditForm
                  booking={booking}
                  onCancel={() => setEditing(false)}
                  onSaved={({ booking: updated, email_sent }) => {
                    setBooking(updated);
                    setEditing(false);
                    const email = updated.guests?.email;
                    setNotice(
                      email_sent && email
                        ? `Booking updated. The new details are on their way to ${email}.`
                        : 'Booking updated. The guest was not emailed.',
                    );
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              ) : (
              <>
              <section className="booking-detail-card">
                <div className="booking-detail-card-heading">
                  <span className="material-symbols-outlined" aria-hidden="true">king_bed</span>
                  <div>
                    <h2>Stay details</h2>
                    <p>{booking.rooms?.room_types?.name || 'Room reservation'}</p>
                  </div>
                </div>
                <div className="booking-detail-fields">
                  <div className="booking-detail-field">
                    <span className="booking-detail-label">Check-in</span>
                    <strong className="booking-detail-value">{formatDate(booking.check_in)}</strong>
                    <span className="booking-detail-hint">From 3:00 PM</span>
                  </div>
                  <div className="booking-detail-field">
                    <span className="booking-detail-label">Check-out</span>
                    <strong className="booking-detail-value">{formatDate(booking.check_out)}</strong>
                    <span className="booking-detail-hint">By 11:00 AM</span>
                  </div>
                  <div className="booking-detail-field">
                    <span className="booking-detail-label">Room</span>
                    <strong className="booking-detail-value">{booking.rooms?.room_number || 'Unassigned'}</strong>
                  </div>
                  <div className="booking-detail-field">
                    <span className="booking-detail-label">Guests and nights</span>
                    <strong className="booking-detail-value">
                      {booking.guests_count ?? '—'} guest{booking.guests_count === 1 ? '' : 's'} · {nights} night{nights === 1 ? '' : 's'}
                    </strong>
                  </div>
                </div>
              </section>

              <section className="booking-detail-card">
                <div className="booking-detail-card-heading">
                  <span className="material-symbols-outlined" aria-hidden="true">person</span>
                  <div>
                    <h2>Guest information</h2>
                    <p>Primary guest for this reservation</p>
                  </div>
                </div>
                <div className="booking-detail-fields">
                  <div className="booking-detail-field">
                    <span className="booking-detail-label">Full name</span>
                    <strong className="booking-detail-value">{booking.guests?.full_name || 'Guest name unavailable'}</strong>
                  </div>
                  <div className="booking-detail-field">
                    <span className="booking-detail-label">Email address</span>
                    <strong className="booking-detail-value">{booking.guests?.email || '—'}</strong>
                  </div>
                  <div className="booking-detail-field">
                    <span className="booking-detail-label">Phone number</span>
                    <strong className="booking-detail-value">{booking.guests?.phone || '—'}</strong>
                  </div>
                </div>
              </section>

              <section className="booking-detail-card">
                <div className="booking-detail-card-heading">
                  <span className="material-symbols-outlined" aria-hidden="true">edit_note</span>
                  <div>
                    <h2>Special requests</h2>
                    <p>Notes shared for the stay</p>
                  </div>
                </div>
                <p className="booking-detail-requests">
                  {booking.special_requests?.trim() || 'No special requests were added.'}
                </p>
              </section>
              </>
              )}
            </div>

            <aside className="booking-detail-aside">
              <section className="booking-detail-card booking-detail-total-card">
                <p className="booking-detail-label">Total booking value</p>
                <strong className="booking-detail-total">
                  ${Number(booking.total_price || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
                <div className="booking-detail-separator" />
                <dl className="booking-detail-meta">
                  <div>
                    <dt>Booking reference</dt>
                    <dd>{booking.booking_code || booking.id}</dd>
                  </div>
                  <div>
                    <dt>Status</dt>
                    <dd>{formatLabel(booking.status)}</dd>
                  </div>
                  <div>
                    <dt>Source</dt>
                    <dd>{formatLabel(booking.source)}</dd>
                  </div>
                  <div>
                    <dt>Created</dt>
                    <dd>{formatDateTime(booking.created_at)}</dd>
                  </div>
                </dl>
              </section>

              {canEdit && !editing && !confirmingCancel && (
                <button
                  type="button"
                  className="booking-detail-edit-action"
                  onClick={() => { setEditing(true); setNotice(null); }}
                >
                  <span className="material-symbols-outlined" aria-hidden="true">edit</span>
                  Edit booking
                </button>
              )}

              {canCancel && !editing && !confirmingCancel && (
                <button
                  type="button"
                  className="booking-detail-cancel-action"
                  onClick={() => { setConfirmingCancel(true); setCancelError(null); }}
                >
                  <span className="material-symbols-outlined" aria-hidden="true">event_busy</span>
                  Cancel booking
                </button>
              )}

              {canCancel && confirmingCancel && (
                <section
                  className="booking-detail-card booking-detail-confirm"
                  role="alertdialog"
                  aria-labelledby="cancel-confirm-title"
                  aria-describedby="cancel-confirm-body"
                >
                  <h2 id="cancel-confirm-title">Cancel this booking?</h2>
                  <p id="cancel-confirm-body">
                    Room {booking.rooms?.room_number || '—'} will be released for {formatDate(booking.check_in)} to {formatDate(booking.check_out)}.
                    {booking.guests?.email
                      ? ` ${booking.guests?.full_name || 'The guest'} will be emailed at ${booking.guests.email}.`
                      : ' There is no email on this booking, so the guest will not be notified.'}
                    {' '}This can't be undone from the dashboard.
                  </p>
                  {cancelError && (
                    <p className="booking-detail-confirm-error" role="alert">{cancelError}</p>
                  )}
                  <div className="booking-detail-confirm-actions">
                    <button
                      type="button"
                      className="booking-detail-confirm-keep"
                      onClick={() => setConfirmingCancel(false)}
                      disabled={cancelling}
                    >
                      Keep booking
                    </button>
                    <button
                      type="button"
                      className="booking-detail-confirm-cancel"
                      onClick={handleCancel}
                      disabled={cancelling}
                      autoFocus
                    >
                      {cancelling ? 'Cancelling…' : 'Yes, cancel'}
                    </button>
                  </div>
                </section>
              )}

              <a className="booking-detail-calendar-action" href="/admin/calendar">
                <span className="material-symbols-outlined" aria-hidden="true">calendar_month</span>
                Return to calendar
              </a>
            </aside>
          </div>
        )}
      </main>
    </AdminLayout>
  );
};

export default BookingDetail;
