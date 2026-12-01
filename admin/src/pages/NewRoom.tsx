import { useEffect, useState, type FormEvent } from 'react';
import AdminLayout from '../components/AdminLayout';
import { hotelService, type RoomType } from '../services/hotelService';
import { apiErrorMessage } from '../services/http';
import './NewRoom.css';

const NewRoom = () => {
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [roomNumber, setRoomNumber] = useState('');
  const [roomTypeId, setRoomTypeId] = useState('');
  const [floor, setFloor] = useState('1');
  const [notes, setNotes] = useState('');
  const [loadingTypes, setLoadingTypes] = useState(true);
  const [typeLoadError, setTypeLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    hotelService.getRoomTypes()
      .then((response) => {
        if (!isCurrent) return;
        setRoomTypes(response.data);
        if (response.data[0]) setRoomTypeId(response.data[0].id);
      })
      .catch(() => {
        if (isCurrent) setTypeLoadError(true);
      })
      .finally(() => {
        if (isCurrent) setLoadingTypes(false);
      });

    return () => { isCurrent = false; };
  }, []);

  const selectedType = roomTypes.find((type) => type.id === roomTypeId);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!roomNumber.trim()) return setError('Enter a room number to continue.');
    if (!roomTypeId) return setError('Choose a room type before saving.');
    if (!Number.isInteger(Number(floor)) || Number(floor) < 1) {
      return setError('Enter a valid floor number.');
    }

    setSaving(true);
    try {
      await hotelService.addRoom({
        roomNumber: roomNumber.trim(),
        roomTypeId,
        floor: Number(floor),
        notes: notes.trim() || undefined,
      });
      window.location.href = '/admin/rooms';
    } catch (requestError) {
      setError(apiErrorMessage(requestError, 'Could not save the room.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout activeSection="rooms">
      <main className="new-room-page">
        <a className="new-room-back" href="/admin/rooms">
          <span className="material-symbols-outlined" aria-hidden="true">arrow_back</span>
          Back to rooms
        </a>

        <section className="new-room-heading">
          <div>
            <p className="new-room-eyebrow">ROOM INVENTORY</p>
            <h1>Add a room</h1>
            <p>Create a room record and assign it to an existing room type.</p>
          </div>
          <span className="new-room-heading-icon material-symbols-outlined" aria-hidden="true">king_bed</span>
        </section>

        {typeLoadError && (
          <div className="new-room-notice" role="alert">
            <span className="material-symbols-outlined" aria-hidden="true">wifi_off</span>
            Room types could not be loaded. Reload this page after reconnecting to the service.
          </div>
        )}

        {!loadingTypes && !typeLoadError && roomTypes.length === 0 && (
          <div className="new-room-notice" role="status">
            <span className="material-symbols-outlined" aria-hidden="true">info</span>
            Add an active room type before creating a room.
          </div>
        )}

        {error && (
          <div className="new-room-notice new-room-notice--error" role="alert">
            <span className="material-symbols-outlined" aria-hidden="true">error</span>
            {error}
          </div>
        )}

        <form className="new-room-form" onSubmit={handleSubmit} aria-busy={saving}>
          <div className="new-room-main">
            <section className="new-room-card">
              <div className="new-room-card-heading">
                <span className="material-symbols-outlined" aria-hidden="true">meeting_room</span>
                <div>
                  <h2>Room details</h2>
                  <p>Set the location and category for this room.</p>
                </div>
              </div>

              <div className="new-room-fields">
                <label className="new-room-field" htmlFor="room-number">
                  <span>Room number</span>
                  <input
                    autoComplete="off"
                    id="room-number"
                    name="roomNumber"
                    placeholder="e.g. 405"
                    required
                    value={roomNumber}
                    onChange={(event) => setRoomNumber(event.target.value)}
                  />
                  <small>Use the number guests and staff see on the property.</small>
                </label>

                <label className="new-room-field" htmlFor="room-type">
                  <span>Room type</span>
                  <select
                    disabled={loadingTypes || roomTypes.length === 0}
                    id="room-type"
                    name="roomType"
                    required
                    value={roomTypeId}
                    onChange={(event) => setRoomTypeId(event.target.value)}
                  >
                    {loadingTypes && <option value="">Loading room types…</option>}
                    {!loadingTypes && roomTypes.length === 0 && <option value="">No room types available</option>}
                    {roomTypes.map((type) => (
                      <option key={type.id} value={type.id}>{type.name}</option>
                    ))}
                  </select>
                  <small>Pricing and occupancy come from this room type.</small>
                </label>

                <label className="new-room-field" htmlFor="room-floor">
                  <span>Floor</span>
                  <input
                    id="room-floor"
                    max={99}
                    min={1}
                    name="floor"
                    required
                    step={1}
                    type="number"
                    value={floor}
                    onChange={(event) => setFloor(event.target.value)}
                  />
                  <small>Enter the room’s floor number.</small>
                </label>
              </div>
            </section>

            <section className="new-room-card">
              <div className="new-room-card-heading">
                <span className="material-symbols-outlined" aria-hidden="true">edit_note</span>
                <div>
                  <h2>Internal notes</h2>
                  <p>Visible to staff managing this property.</p>
                </div>
              </div>
              <label className="new-room-field" htmlFor="room-notes">
                <span className="new-room-sr-only">Internal notes</span>
                <textarea
                  id="room-notes"
                  name="notes"
                  placeholder="Add access details, maintenance notes, or other staff-only context."
                  rows={4}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </label>
            </section>
          </div>

          <aside className="new-room-aside">
            <section className="new-room-preview-card">
              <div className="new-room-preview-top">
                <span className="new-room-preview-icon material-symbols-outlined" aria-hidden="true">bed</span>
                <span className="new-room-status"><span />Available</span>
              </div>
              <p className="new-room-preview-label">ROOM PREVIEW</p>
              <h2>{roomNumber.trim() || 'New room'}</h2>
              <p className="new-room-preview-type">
                {loadingTypes ? 'Loading room types…' : selectedType?.name || 'Choose a room type'}
                {floor && ` · Floor ${floor}`}
              </p>

              <div className="new-room-preview-metrics">
                <div>
                  <span>Nightly rate</span>
                  <strong>{selectedType ? `$${Number(selectedType.base_price).toFixed(2)}` : '—'}</strong>
                </div>
                <div>
                  <span>Max occupancy</span>
                  <strong>{selectedType ? `${selectedType.capacity} guests` : '—'}</strong>
                </div>
              </div>

              {selectedType?.description && (
                <p className="new-room-preview-description">{selectedType.description}</p>
              )}

              {selectedType?.amenities?.length ? (
                <div className="new-room-amenities">
                  <span>Included amenities</span>
                  <div>
                    {selectedType.amenities.map((amenity) => <span key={amenity}>{amenity}</span>)}
                  </div>
                </div>
              ) : null}

              <p className="new-room-default-status">
                <span className="material-symbols-outlined" aria-hidden="true">info</span>
                New rooms start as available. You can update the status from room management.
              </p>
            </section>

            <div className="new-room-actions">
              <a className="new-room-cancel" href="/admin/rooms">Cancel</a>
              <button className="new-room-submit" disabled={saving || loadingTypes || !roomTypeId} type="submit">
                <span className="material-symbols-outlined" aria-hidden="true">{saving ? 'hourglass_top' : 'add'}</span>
                {saving ? 'Saving room…' : 'Save room'}
              </button>
            </div>
          </aside>
        </form>
      </main>
    </AdminLayout>
  );
};

export default NewRoom;
