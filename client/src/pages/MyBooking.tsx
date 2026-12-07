import { useState, type FormEvent } from 'react';
import Layout from '../components/Layout';
import { hotelService, type BookingLookup } from '../services/hotelService';
import { apiErrorMessage } from '../services/http';

const fmtDate = (d: string) => {
  try {
    return new Date(d.slice(0, 10) + 'T00:00:00').toLocaleDateString(undefined, {
      weekday: 'short', year: 'numeric', month: 'short', day: 'numeric',
    });
  } catch {
    return d;
  }
};

const statusLabel = (s: string) =>
  s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

// Local calendar dates as YYYY-MM-DD (what <input type="date"> uses).
const toISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (iso: string, days: number) => {
  const d = new Date(iso + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return toISODate(d);
};
const nightsBetween = (checkIn: string, checkOut: string) =>
  Math.max(0, Math.round(
    (new Date(checkOut.slice(0, 10) + 'T00:00:00').getTime() -
      new Date(checkIn.slice(0, 10) + 'T00:00:00').getTime()) / 86400000,
  ));
const money = (n: number) => `$${Number(n || 0).toFixed(2)}`;

const inputClass =
  'w-full border border-stone-300 px-4 py-3 font-body-md focus:border-[#776E20] outline-none bg-white';
const labelClass = 'font-label-caps text-stone-500 block mb-2';
const primaryButton =
  'px-8 py-4 bg-stone-900 text-white font-label-caps tracking-[0.2em] uppercase hover:bg-[#776e20] transition-colors disabled:opacity-60';
const secondaryButton =
  'px-8 py-4 border border-stone-900 text-stone-900 font-label-caps tracking-[0.2em] uppercase hover:bg-stone-900 hover:text-white transition-colors disabled:opacity-60';

type Mode = 'view' | 'edit' | 'cancel';

const MyBooking = () => {
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<BookingLookup | null>(null);

  const [mode, setMode] = useState<Mode>('view');
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Edit form fields
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [guestsCount, setGuestsCount] = useState(1);
  const [phone, setPhone] = useState('');
  const [requests, setRequests] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBooking(null);
    if (!code.trim() || !email.trim()) {
      setError('Please enter your booking code and email.');
      return;
    }
    setBusy(true);
    try {
      const res = await hotelService.lookupBooking(code.trim(), email.trim());
      setBooking(res.data);
      setMode('view');
      setNotice(null);
    } catch (err) {
      setError(apiErrorMessage(err, 'We could not find a booking matching that code and email.'));
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setBooking(null);
    setError(null);
    setNotice(null);
    setMode('view');
  };

  const startEdit = () => {
    if (!booking) return;
    setCheckIn(booking.check_in.slice(0, 10));
    setCheckOut(booking.check_out.slice(0, 10));
    setGuestsCount(booking.guests_count);
    setPhone(booking.guest_phone || '');
    setRequests(booking.special_requests || '');
    setActionError(null);
    setNotice(null);
    setMode('edit');
  };

  const emailedNotice = (done: string, sent?: boolean) =>
    sent
      ? `${done} We've emailed the details to ${email.trim()}.`
      : `${done} Please keep your booking code for your records.`;

  const saveChanges = async (e: FormEvent) => {
    e.preventDefault();
    if (!booking) return;
    if (checkOut <= checkIn) {
      setActionError('Check-out must be after check-in.');
      return;
    }
    setSaving(true);
    setActionError(null);
    try {
      const res = await hotelService.updateBooking(booking.booking_code, email.trim(), {
        checkIn,
        checkOut,
        guestsCount,
        specialRequests: requests,
        guestPhone: phone,
      });
      setBooking(res.data);
      setMode('view');
      setNotice(emailedNotice('Your booking has been updated.', res.data.email_sent));
    } catch (err) {
      setActionError(apiErrorMessage(err, 'We could not update your booking. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const confirmCancel = async () => {
    if (!booking) return;
    setSaving(true);
    setActionError(null);
    try {
      const res = await hotelService.cancelBooking(booking.booking_code, email.trim());
      setBooking(res.data);
      setMode('view');
      setNotice(emailedNotice('Your booking has been cancelled.', res.data.email_sent));
    } catch (err) {
      setActionError(apiErrorMessage(err, 'We could not cancel your booking. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  if (booking) {
    const nights = nightsBetween(booking.check_in, booking.check_out);
    const tomorrow = addDays(toISODate(new Date()), 1);
    const capacity = booking.capacity ?? Math.max(booking.guests_count, 1);
    const editNights = checkIn && checkOut ? nightsBetween(checkIn, checkOut) : 0;
    const datesChanged =
      checkIn !== booking.check_in.slice(0, 10) || checkOut !== booking.check_out.slice(0, 10);
    const estimate = datesChanged && booking.nightly_rate != null
      ? Number(booking.nightly_rate) * editNights
      : Number(booking.total_price);
    const isCancelled = booking.status === 'cancelled';

    return (
      <Layout>
        <div className="pt-40 pb-32 px-6 md:px-12 flex justify-center">
          <div className="w-full max-w-xl">
            <span className="font-label-caps text-[#776E20] mb-4 block text-center">YOUR RESERVATION</span>
            <h1 className="font-display-lg text-4xl text-stone-900 mb-2 text-center">{booking.booking_code}</h1>
            <p className={`text-center font-body-md mb-10 ${isCancelled ? 'text-red-700' : 'text-stone-500'}`}>
              {statusLabel(booking.status)}
            </p>

            {notice && (
              <p className="mb-8 border border-[#776E20]/40 bg-[#776E20]/5 px-5 py-4 text-center text-stone-800 font-body-md" role="status">
                {notice}
              </p>
            )}

            {mode === 'edit' ? (
              <form className="border border-stone-200 p-8 mb-10 grid grid-cols-1 md:grid-cols-2 gap-6" onSubmit={saveChanges}>
                <h2 className="md:col-span-2 font-display-lg text-2xl text-stone-900">Change your booking</h2>
                <div>
                  <label className={labelClass} htmlFor="mb-check-in">CHECK-IN</label>
                  <input
                    id="mb-check-in"
                    className={inputClass}
                    type="date"
                    required
                    min={tomorrow}
                    value={checkIn}
                    onChange={(e) => {
                      setCheckIn(e.target.value);
                      if (checkOut && e.target.value && checkOut <= e.target.value) setCheckOut(addDays(e.target.value, 1));
                    }}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="mb-check-out">CHECK-OUT</label>
                  <input
                    id="mb-check-out"
                    className={inputClass}
                    type="date"
                    required
                    min={checkIn ? addDays(checkIn, 1) : addDays(tomorrow, 1)}
                    value={checkOut}
                    onChange={(e) => setCheckOut(e.target.value)}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="mb-guests">GUESTS</label>
                  <select
                    id="mb-guests"
                    className={inputClass}
                    value={guestsCount}
                    onChange={(e) => setGuestsCount(Number(e.target.value))}
                  >
                    {Array.from({ length: capacity }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>{n} guest{n === 1 ? '' : 's'}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass} htmlFor="mb-phone">PHONE</label>
                  <input
                    id="mb-phone"
                    className={inputClass}
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className={labelClass} htmlFor="mb-requests">SPECIAL REQUESTS</label>
                  <textarea
                    id="mb-requests"
                    className={`${inputClass} min-h-24`}
                    maxLength={1000}
                    value={requests}
                    onChange={(e) => setRequests(e.target.value)}
                  />
                </div>
                <div className="md:col-span-2 flex justify-between border-t border-stone-200 pt-4 font-bold">
                  <span>New total{editNights > 0 ? ` (${editNights} night${editNights === 1 ? '' : 's'})` : ''}</span>
                  <span>{money(estimate)}</span>
                </div>
                <p className="md:col-span-2 -mt-3 text-stone-500 text-sm">
                  Your {booking.room_type} is kept if it's free for the new dates; otherwise we'll move you to
                  another {booking.room_type}. To change room type or your name or email, please contact the hotel.
                </p>
                {actionError && <p className="md:col-span-2 text-red-700 text-sm" role="alert">{actionError}</p>}
                <div className="md:col-span-2 flex flex-col sm:flex-row gap-3 justify-end">
                  <button type="button" className={secondaryButton} onClick={() => setMode('view')} disabled={saving}>
                    Back
                  </button>
                  <button type="submit" className={primaryButton} disabled={saving}>
                    {saving ? 'Saving…' : 'Save Changes'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="border border-stone-200 p-8 text-left space-y-3 mb-10">
                <div className="flex justify-between"><span className="text-stone-500">Guest</span><span>{booking.guest_name}</span></div>
                <div className="flex justify-between"><span className="text-stone-500">Room</span><span>{booking.room_type} · {booking.room_number}</span></div>
                <div className="flex justify-between"><span className="text-stone-500">Check-in</span><span>{fmtDate(booking.check_in)}</span></div>
                <div className="flex justify-between"><span className="text-stone-500">Check-out</span><span>{fmtDate(booking.check_out)}</span></div>
                <div className="flex justify-between"><span className="text-stone-500">Guests</span><span>{booking.guests_count}</span></div>
                {booking.guest_phone && (
                  <div className="flex justify-between"><span className="text-stone-500">Phone</span><span>{booking.guest_phone}</span></div>
                )}
                {booking.special_requests && (
                  <div className="flex justify-between gap-8"><span className="text-stone-500">Requests</span><span className="text-right">{booking.special_requests}</span></div>
                )}
                <div className="flex justify-between font-bold border-t border-stone-200 pt-3"><span>Total{nights > 0 ? ` (${nights} night${nights === 1 ? '' : 's'})` : ''}</span><span>{money(booking.total_price)}</span></div>
              </div>
            )}

            {mode === 'cancel' && (
              <div className="border border-red-200 bg-red-50/60 p-8 mb-10" role="alertdialog" aria-labelledby="mb-cancel-title">
                <h2 id="mb-cancel-title" className="font-display-lg text-2xl text-stone-900 mb-3">Cancel this booking?</h2>
                <p className="text-stone-600 font-body-md mb-6">
                  Your {booking.room_type} for {fmtDate(booking.check_in)} to {fmtDate(booking.check_out)} will be
                  released. This can't be undone online. If you change your mind you'll need to book again.
                </p>
                {actionError && <p className="mb-4 text-red-700 text-sm" role="alert">{actionError}</p>}
                <div className="flex flex-col sm:flex-row gap-3 justify-end">
                  <button type="button" className={secondaryButton} onClick={() => setMode('view')} disabled={saving}>
                    Keep Booking
                  </button>
                  <button
                    type="button"
                    className="px-8 py-4 bg-red-800 text-white font-label-caps tracking-[0.2em] uppercase hover:bg-red-900 transition-colors disabled:opacity-60"
                    onClick={confirmCancel}
                    disabled={saving}
                  >
                    {saving ? 'Cancelling…' : 'Yes, Cancel'}
                  </button>
                </div>
              </div>
            )}

            {mode === 'view' && (
              <div className="flex flex-col items-center gap-4">
                {booking.can_manage && (
                  <div className="flex flex-col sm:flex-row gap-3">
                    <button type="button" className={primaryButton} onClick={startEdit}>
                      Change Booking
                    </button>
                    <button
                      type="button"
                      className="px-8 py-4 border border-red-800 text-red-800 font-label-caps tracking-[0.2em] uppercase hover:bg-red-800 hover:text-white transition-colors"
                      onClick={() => { setActionError(null); setNotice(null); setMode('cancel'); }}
                    >
                      Cancel Booking
                    </button>
                  </div>
                )}
                {booking.can_manage === false && !isCancelled && (
                  <p className="text-center text-stone-500 font-body-md">
                    This booking can no longer be changed online. Please contact the hotel for help.
                  </p>
                )}
                <button onClick={reset} className="font-label-caps tracking-[0.2em] uppercase text-stone-500 underline underline-offset-4 hover:text-stone-900">
                  Look Up Another
                </button>
              </div>
            )}
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="pt-40 pb-32 px-6 md:px-12 flex justify-center">
        <div className="w-full max-w-md">
          <span className="font-label-caps text-[#776E20] mb-4 block text-center">MY BOOKING</span>
          <h1 className="font-display-lg text-4xl text-stone-900 mb-4 text-center">Find Your Reservation</h1>
          <p className="text-center text-stone-500 font-body-md mb-10">
            Enter the booking code from your confirmation along with the email you booked with.
            You can view, change or cancel your stay from here.
          </p>
          {error && <p className="mb-6 text-center text-red-700 text-sm">{error}</p>}
          <form className="flex flex-col gap-6" onSubmit={handleSubmit}>
            <input
              className="w-full border border-stone-300 px-4 py-4 font-body-md focus:border-[#776E20] outline-none tracking-widest uppercase"
              placeholder="Booking code (e.g. MC-7K4PQ9RD)"
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <input
              className="w-full border border-stone-300 px-4 py-4 font-body-md focus:border-[#776E20] outline-none"
              placeholder="Email address"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button
              className="w-full py-4 bg-stone-900 text-white font-label-caps tracking-[0.2em] uppercase hover:bg-[#776e20] transition-colors disabled:opacity-60"
              type="submit"
              disabled={busy}
            >
              {busy ? 'Searching…' : 'View My Booking'}
            </button>
          </form>
          <p className="mt-8 text-center text-stone-500 font-body-md">
            No reservation yet? <a className="text-[#776E20] underline" href="/book">Book your stay</a>
          </p>
        </div>
      </div>
    </Layout>
  );
};

export default MyBooking;
