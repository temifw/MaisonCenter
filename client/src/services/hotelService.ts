import apiClient from './http';

export interface RoomType {
  id: string;
  name: string;
  description?: string;
  base_price: number;
  capacity: number;
  amenities?: string[];
}

export interface Booking {
  id: string;
  booking_code: string;
  room_id: string;
  check_in: string;
  check_out: string;
  status: string;
  total_price: number;
  rooms?: { room_number: string; room_types?: { name: string } };
  /** Set by POST /bookings: true when a confirmation email was dispatched. */
  email_sent?: boolean;
}

// Shape returned by the public code+email lookup (get_booking_by_code RPC).
export interface BookingLookup {
  booking_code: string;
  status: string;
  check_in: string;
  check_out: string;
  guests_count: number;
  total_price: number;
  special_requests?: string | null;
  created_at: string;
  guest_name: string;
  room_number: string;
  room_type: string;
  // Added in migration 008 (older databases simply omit them).
  guest_phone?: string | null;
  capacity?: number;
  nightly_rate?: number;
  /** True while the guest may still change or cancel online. */
  can_manage?: boolean;
  updated_at?: string;
  /** Set by change/cancel: true when an email was dispatched. */
  email_sent?: boolean;
}

export interface BookingChange {
  checkIn: string;
  checkOut: string;
  guestsCount: number;
  specialRequests?: string;
  guestPhone?: string;
}

export interface NewBookingPayload {
  roomTypeId: string;
  checkIn: string;
  checkOut: string;
  guestName: string;
  guestEmail?: string;
  guestPhone?: string;
  guestsCount?: number;
  specialRequests?: string;
}

export const hotelService = {
  getRoomTypes: () => apiClient.get<RoomType[]>('/rooms/types'),
  getAvailability: (roomTypeId: string, checkIn: string, checkOut: string) =>
    apiClient.get('/rooms/availability', { params: { roomTypeId, checkIn, checkOut } }),
  createBooking: (data: NewBookingPayload) => apiClient.post<Booking>('/bookings', data),
  // Public: find a reservation with the booking code + the email it was made with.
  lookupBooking: (code: string, email: string) =>
    apiClient.post<BookingLookup>('/bookings/lookup', { code, email }),
  // Public, same code + email pair: change or cancel your own booking.
  updateBooking: (code: string, email: string, change: BookingChange) =>
    apiClient.patch<BookingLookup>('/bookings/manage', { code, email, ...change }),
  cancelBooking: (code: string, email: string) =>
    apiClient.post<BookingLookup>('/bookings/manage/cancel', { code, email }),
};
