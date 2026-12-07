import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  hotelService,
  type Booking,
  type Room,
  type RoomType,
  type UpdateBookingResult,
} from '../services/hotelService';
import { apiErrorMessage } from '../services/http';

interface Props {
  booking: Booking;
  onSaved: (result: UpdateBookingResult) => void;
  onCancel: () => void;
}

const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const nightsBetween = (a: string, b: string) =>
  Math.max(0, Math.round((new Date(`${b}T00:00:00`).getTime() - new Date(`${a}T00:00:00`).getTime()) / 86_400_000));

// Staff edit form for one booking. Leaving "Room" on automatic keeps the
// current room when it still fits the new dates and type; the server
// moves the booking to another free room of the type otherwise.
const BookingEditForm = ({ booking, onSaved, onCancel }: Props) => {
  const currentTypeId = booking.rooms?.room_type_id || '';

  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [checkIn, setCheckIn] = useState(booking.check_in.slice(0, 10));
  const [checkOut, setCheckOut] = useState(booking.check_out.slice(0, 10));
  const [roomTypeId, setRoomTypeId] = useState(currentTypeId);
  const [roomId, setRoomId] = useState('');
  const [guestsCount, setGuestsCount] = useState(booking.guests_count ?? 1);
  const [guestName, setGuestName] = useState(booking.guests?.full_name || '');
  const [guestEmail, setGuestEmail] = useState(booking.guests?.email || '');
  const [guestPhone, setGuestPhone] = useState(booking.guests?.phone || '');
  const [requests, setRequests] = useState(booking.special_requests || '');
  const [notifyGuest, setNotifyGuest] = useState(true);

  const [freeRooms, setFreeRooms] = useState<Room[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    hotelService.getRoomTypes()
      .then((res) => setRoomTypes(res.data))
      .catch(() => setRoomTypes([]));
  }, []);

  // Free rooms for the chosen type and dates, for the "Room" picker.
  // The booking's own room shows as taken here (by this booking), so it
  // is offered separately as "keep current room".
  useEffect(() => {
    let current = true;
    if (!roomTypeId || !checkIn || !checkOut || checkOut <= checkIn) return;
    hotelService.getAvailability(roomTypeId, checkIn, checkOut)
      .then((res) => { if (current) setFreeRooms(res.data); })
      .catch(() => { if (current) setFreeRooms([]); });
    return () => { current = false; };
  }, [roomTypeId, checkIn, checkOut]);

  const selectedType = roomTypes.find((t) => t.id === roomTypeId);
  const capacity = selectedType?.capacity ?? Math.max(guestsCount, 1);
  const nights = nightsBetween(checkIn, checkOut);
  const priceChanges =
    checkIn !== booking.check_in.slice(0, 10) ||
    checkOut !== booking.check_out.slice(0, 10) ||
    roomTypeId !== currentTypeId;
  const estimate = priceChanges && selectedType
    ? Number(selectedType.base_price) * nights
    : Number(booking.total_price || 0);

  const roomOptions = useMemo(
    () => freeRooms.filter((r) => r.room_number !== booking.rooms?.room_number),
    [freeRooms, booking.rooms?.room_number],
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (checkOut <= checkIn) {
      setError('Check-out must be after check-in.');
      return;
    }
    if (guestsCount > capacity) {
      setError(`${selectedType?.name || 'This room'} sleeps at most ${capacity}.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await hotelService.updateBooking(booking.id, {
        checkIn,
        checkOut,
        guestsCount,
        specialRequests: requests,
        roomTypeId: roomTypeId || undefined,
        roomId: roomId || undefined,
        guestName,
        guestEmail,
        guestPhone,
        notifyGuest,
      });
      onSaved(res.data);
    } catch (requestError) {
      setError(apiErrorMessage(requestError, 'The booking could not be updated. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="booking-detail-card booking-edit" onSubmit={handleSubmit}>
      <div className="booking-detail-card-heading">
        <span className="material-symbols-outlined" aria-hidden="true">edit_calendar</span>
        <div>
          <h2>Edit booking</h2>
          <p>Changes are checked against availability when you save.</p>
        </div>
      </div>

      <fieldset className="booking-edit-group">
        <legend>Stay</legend>
        <label>
          <span>Check-in</span>
          <input
            type="date"
            required
            value={checkIn}
            onChange={(e) => {
              setCheckIn(e.target.value);
              setRoomId('');
              if (e.target.value && checkOut <= e.target.value) setCheckOut(addDays(e.target.value, 1));
            }}
          />
        </label>
        <label>
          <span>Check-out</span>
          <input
            type="date"
            required
            min={checkIn ? addDays(checkIn, 1) : undefined}
            value={checkOut}
            onChange={(e) => { setCheckOut(e.target.value); setRoomId(''); }}
          />
        </label>
        <label>
          <span>Room type</span>
          <select
            value={roomTypeId}
            onChange={(e) => { setRoomTypeId(e.target.value); setRoomId(''); }}
          >
            {roomTypes.length === 0 && <option value={roomTypeId}>{booking.rooms?.room_types?.name || 'Current type'}</option>}
            {roomTypes.map((t) => (
              <option key={t.id} value={t.id}>{t.name} (sleeps {t.capacity})</option>
            ))}
          </select>
        </label>
        <label>
          <span>Room</span>
          <select value={roomId} onChange={(e) => setRoomId(e.target.value)}>
            <option value="">
              {roomTypeId === currentTypeId
                ? `Keep room ${booking.rooms?.room_number || ''} if free, else any free room`
                : 'Any free room of this type'}
            </option>
            {roomOptions.map((r) => (
              <option key={r.id} value={r.id}>Room {r.room_number}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Guests</span>
          <select value={guestsCount} onChange={(e) => setGuestsCount(Number(e.target.value))}>
            {Array.from({ length: Math.max(capacity, guestsCount) }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n} disabled={n > capacity}>{n}</option>
            ))}
          </select>
        </label>
      </fieldset>

      <fieldset className="booking-edit-group">
        <legend>Guest</legend>
        <label>
          <span>Full name</span>
          <input type="text" required value={guestName} onChange={(e) => setGuestName(e.target.value)} />
        </label>
        <label>
          <span>Email</span>
          <input type="email" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} />
        </label>
        <label>
          <span>Phone</span>
          <input type="tel" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} />
        </label>
        <p className="booking-edit-hint">
          Name, email and phone update this guest's directory entry, so they apply to all of their bookings.
        </p>
      </fieldset>

      <label className="booking-edit-wide">
        <span>Special requests</span>
        <textarea maxLength={1000} value={requests} onChange={(e) => setRequests(e.target.value)} />
      </label>

      <div className="booking-edit-total">
        <span>{priceChanges ? 'New total' : 'Total (unchanged)'} · {nights} night{nights === 1 ? '' : 's'}</span>
        <strong>${estimate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
      </div>

      <label className="booking-edit-check">
        <input
          type="checkbox"
          checked={notifyGuest && Boolean(guestEmail)}
          disabled={!guestEmail}
          onChange={(e) => setNotifyGuest(e.target.checked)}
        />
        <span>{guestEmail ? `Email the updated booking to ${guestEmail}` : 'No email address, so the guest won\'t be notified'}</span>
      </label>

      {error && <p className="booking-detail-confirm-error" role="alert">{error}</p>}

      <div className="booking-detail-confirm-actions">
        <button type="button" className="booking-detail-confirm-keep" onClick={onCancel} disabled={saving}>
          Discard changes
        </button>
        <button type="submit" className="booking-edit-save" disabled={saving}>
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </form>
  );
};

export default BookingEditForm;
