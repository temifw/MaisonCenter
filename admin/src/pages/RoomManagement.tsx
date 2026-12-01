import { useEffect, useMemo, useState } from 'react';
import AdminLayout from '../components/AdminLayout';
import { hotelService, type Room } from '../services/hotelService';
import './RoomManagement.css';

type RoomFilter = 'all' | Room['status'];

const STATUS_ORDER: Room['status'][] = ['available', 'occupied', 'cleaning', 'maintenance'];

const STATUS_META: Record<Room['status'], { label: string; tone: string }> = {
  available: { label: 'Available', tone: 'available' },
  occupied: { label: 'Occupied', tone: 'occupied' },
  cleaning: { label: 'Cleaning', tone: 'cleaning' },
  maintenance: { label: 'Maintenance', tone: 'maintenance' },
};

const statusLabel = (status: Room['status']) => STATUS_META[status]?.label ?? status;

const RoomManagement = () => {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [filter, setFilter] = useState<RoomFilter>('all');
  const [floor, setFloor] = useState('all');
  const [search, setSearch] = useState('');
  const [updatingRooms, setUpdatingRooms] = useState<Set<string>>(() => new Set());
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional: show loading/reset state when the request inputs change
    setLoading(true);
    setLoadError(false);

    hotelService
      .getRooms()
      .then((response) => {
        if (isCurrent) setRooms(response.data.filter((room) => room.is_active !== false));
      })
      .catch(() => {
        if (isCurrent) {
          setRooms([]);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [refreshKey]);

  const counts = useMemo(() => {
    const result: Record<Room['status'], number> = {
      available: 0,
      occupied: 0,
      cleaning: 0,
      maintenance: 0,
    };
    rooms.forEach((room) => {
      if (result[room.status] !== undefined) result[room.status] += 1;
    });
    return result;
  }, [rooms]);

  const floors = useMemo(
    () => Array.from(new Set(rooms.map((room) => room.floor).filter((value): value is number => value != null))).sort((a, b) => a - b),
    [rooms],
  );
  const occupancy = rooms.length ? Math.round((counts.occupied / rooms.length) * 100) : 0;
  const searchValue = search.trim().toLowerCase();
  const visibleRooms = rooms.filter((room) => {
    const matchesStatus = filter === 'all' || room.status === filter;
    const matchesFloor = floor === 'all' || String(room.floor ?? '') === floor;
    const matchesSearch = !searchValue || [room.room_number, room.room_types?.name, room.notes]
      .some((value) => value?.toLowerCase().includes(searchValue));
    return matchesStatus && matchesFloor && matchesSearch;
  });

  const changeStatus = async (room: Room, status: Room['status']) => {
    const previousStatus = room.status;
    setActionError(null);
    setUpdatingRooms((current) => new Set(current).add(room.id));
    setRooms((current) => current.map((item) => (item.id === room.id ? { ...item, status } : item)));

    try {
      await hotelService.setRoomStatus(room.id, status);
    } catch {
      setRooms((current) => current.map((item) => (item.id === room.id ? { ...item, status: previousStatus } : item)));
      setActionError(`Could not update room ${room.room_number}. Its previous status has been restored.`);
    } finally {
      setUpdatingRooms((current) => {
        const next = new Set(current);
        next.delete(room.id);
        return next;
      });
    }
  };

  const statItems = [
    { label: 'Total rooms', value: rooms.length, note: `${floors.length} active floors`, icon: 'king_bed', tone: 'blue' },
    { label: 'Available', value: counts.available, note: 'Ready for check-in', icon: 'check_circle', tone: 'green' },
    { label: 'Occupied', value: counts.occupied, note: `${occupancy}% occupancy`, icon: 'hotel', tone: 'amber' },
    { label: 'Needs attention', value: counts.cleaning + counts.maintenance, note: `${counts.cleaning} cleaning · ${counts.maintenance} maintenance`, icon: 'build', tone: 'rose' },
  ];

  return (
    <AdminLayout
      activeSection="rooms"
      topbarActions={(
        <button
          className={`admin-refresh-button${loading ? ' is-refreshing' : ''}`}
          onClick={() => {
            setLoading(true);
            setRefreshKey((key) => key + 1);
          }}
          type="button"
          aria-label={loading ? 'Loading rooms' : 'Refresh rooms'}
          title={loading ? 'Loading rooms' : 'Refresh rooms'}
          aria-busy={loading}
          disabled={loading}
        >
          <span className="material-symbols-outlined" aria-hidden="true">refresh</span>
        </button>
      )}
    >
      <main className="rooms-page">
        <section className="rooms-page-heading">
          <div>
            <p className="rooms-eyebrow">PROPERTY OPERATIONS</p>
            <h1>Room management</h1>
            <p>{loading ? 'Room inventory and status at a glance.' : `${rooms.length} active room${rooms.length === 1 ? '' : 's'} across ${floors.length} floor${floors.length === 1 ? '' : 's'}.`}</p>
          </div>
          <a className="rooms-primary-action" href="/admin/new-room">
            <span className="material-symbols-outlined" aria-hidden="true">add</span>
            Add room
          </a>
        </section>

        {loadError && (
          <div className="rooms-notice" role="status">
            <span className="material-symbols-outlined" aria-hidden="true">wifi_off</span>
            <span>Room inventory could not be loaded.</span>
            <button onClick={() => setRefreshKey((key) => key + 1)} type="button">Try again</button>
          </div>
        )}
        {actionError && (
          <div className="rooms-notice rooms-notice--error" role="alert">
            <span className="material-symbols-outlined" aria-hidden="true">error</span>
            <span>{actionError}</span>
            <button onClick={() => setActionError(null)} type="button" aria-label="Dismiss error">close</button>
          </div>
        )}

        <section className="rooms-stat-grid" aria-label="Room summary" aria-busy={loading}>
          {statItems.map((item) => (
            <article className={`rooms-stat-card rooms-stat-card--${item.tone}`} key={item.label}>
              <span className="rooms-stat-icon material-symbols-outlined" aria-hidden="true">{item.icon}</span>
              <div className="rooms-stat-copy">
                <span>{item.label}</span>
                <strong>{loading ? '—' : item.value}</strong>
                <small>{loading ? 'Loading room data…' : item.note}</small>
              </div>
            </article>
          ))}
        </section>

        <section className="rooms-inventory-panel">
          <div className="rooms-inventory-heading">
            <div>
              <h2>Room inventory</h2>
              <p>{loading ? 'Loading rooms…' : `${visibleRooms.length} of ${rooms.length} rooms shown`}</p>
            </div>
            <div className="rooms-filters">
              <label className="rooms-search">
                <span className="material-symbols-outlined" aria-hidden="true">search</span>
                <input
                  aria-label="Search rooms"
                  placeholder="Search room or type"
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
                {search && <button type="button" onClick={() => setSearch('')} aria-label="Clear room search"><span className="material-symbols-outlined">close</span></button>}
              </label>
              <label className="rooms-floor-filter">
                <span className="rooms-sr-only">Filter by floor</span>
                <select value={floor} onChange={(event) => setFloor(event.target.value)}>
                  <option value="all">All floors</option>
                  {floors.map((floorNumber) => <option key={floorNumber} value={floorNumber}>Floor {floorNumber}</option>)}
                </select>
                <span className="material-symbols-outlined" aria-hidden="true">expand_more</span>
              </label>
            </div>
          </div>

          <div className="rooms-status-filters" role="group" aria-label="Filter rooms by status">
            <button className={filter === 'all' ? 'is-selected' : ''} onClick={() => setFilter('all')} type="button">
              All rooms <span>{rooms.length}</span>
            </button>
            {STATUS_ORDER.map((status) => (
              <button className={`rooms-filter-${status}${filter === status ? ' is-selected' : ''}`} onClick={() => setFilter(status)} type="button" key={status}>
                <span className="rooms-status-dot" aria-hidden="true" />
                {statusLabel(status)} <span>{counts[status]}</span>
              </button>
            ))}
          </div>

          <div className="rooms-card-grid" aria-busy={loading}>
            {loading && Array.from({ length: 4 }, (_, index) => (
              <div className="rooms-skeleton" key={index} aria-hidden="true">
                <span /><span /><span /><span />
              </div>
            ))}
            {!loading && visibleRooms.map((room) => {
              const status = STATUS_META[room.status];
              const isUpdating = updatingRooms.has(room.id);
              return (
                <article className="rooms-room-card" key={room.id}>
                  <div className="rooms-room-card-header">
                    <div className="rooms-room-number-block">
                      <span>ROOM</span>
                      <strong>{room.room_number}</strong>
                    </div>
                    <span className={`rooms-status-badge rooms-status-badge--${status.tone}`}>
                      <span className="rooms-status-dot" aria-hidden="true" />
                      {status.label}
                    </span>
                  </div>
                  <div className="rooms-room-card-body">
                    <h3>{room.room_types?.name ?? 'Room'}</h3>
                    <div className="rooms-room-details">
                      <span><span className="material-symbols-outlined" aria-hidden="true">layers</span>Floor {room.floor ?? '—'}</span>
                      {room.room_types?.capacity != null && (
                        <span><span className="material-symbols-outlined" aria-hidden="true">person</span>Up to {room.room_types.capacity}</span>
                      )}
                    </div>
                    {room.notes && <p className="rooms-room-note">{room.notes}</p>}
                  </div>
                  <div className="rooms-room-card-footer">
                    <label htmlFor={`room-status-${room.id}`}>Room status</label>
                    <div className="rooms-status-select-wrap">
                      <select
                        id={`room-status-${room.id}`}
                        value={room.status}
                        disabled={isUpdating}
                        onChange={(event) => changeStatus(room, event.target.value as Room['status'])}
                      >
                        {STATUS_ORDER.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}
                      </select>
                      {isUpdating ? <span className="rooms-updating-label">Saving…</span> : <span className="material-symbols-outlined" aria-hidden="true">expand_more</span>}
                    </div>
                  </div>
                </article>
              );
            })}

            {!loading && !loadError && visibleRooms.length === 0 && (
              <div className="rooms-empty-state">
                <span className="material-symbols-outlined" aria-hidden="true">bed</span>
                <h3>{rooms.length ? 'No rooms match these filters' : 'No rooms yet'}</h3>
                <p>{rooms.length ? 'Try another status, floor, or search term.' : 'Add your first room to start managing the property.'}</p>
                {rooms.length ? (
                  <button onClick={() => { setFilter('all'); setFloor('all'); setSearch(''); }} type="button">Clear filters</button>
                ) : (
                  <a href="/admin/new-room">Add a room</a>
                )}
              </div>
            )}
          </div>
        </section>
      </main>
    </AdminLayout>
  );
};

export default RoomManagement;
