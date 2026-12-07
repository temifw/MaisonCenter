// =====================================================================
// /api/bookings — create (guest or logged-in or walk-in), list, cancel,
// and the admin calendar. The atomic, race-proof work happens in the
// create_booking / cancel_booking RPCs; this layer just routes and maps
// errors to sensible HTTP status codes.
// =====================================================================

const express = require("express");
const router = express.Router();
const { requireAuth, requireStaff } = require("../middleware/auth");
const {
  sendBookingEmail,
  sendCancellationEmail,
  sendBookingUpdateEmail,
  isConfigured: emailEnabled,
} = require("../lib/email");
const { EMAIL_RE, validateDates } = require("../lib/validate");

// On serverless the function may be frozen the moment we respond, so a
// detached email promise would never finish. See the note in POST /.
const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const EMAIL_TIMEOUT_MS = Number(process.env.EMAIL_TIMEOUT_MS || 8000);

// Wait for `promise`, but give up after `ms` so a hanging mail server
// can't hold the booking response open. The send may still complete;
// we simply stop waiting for it.
function withTimeout(promise, ms, ref, kind = "Confirmation") {
  let timer;
  return Promise.race([
    promise,
    new Promise((resolve) => {
      timer = setTimeout(() => {
        console.warn(`[bookings] ${kind} email for ${ref} exceeded ${ms}ms — not waiting.`);
        resolve();
      }, ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

// Turn a Postgres RPC error message into an HTTP status. Conflicts
// (room taken / sold out) are 409 so the UI can prompt "pick again".
function sendRpcError(res, error) {
  const msg = error.message || "Request failed";
  if (/already booked|just booked|no rooms|not available/i.test(msg)) {
    return res.status(409).json({ error: msg });
  }
  return res.status(400).json({ error: msg });
}

// One booking with what the staff Booking Detail page shows.
const BOOKING_DETAIL =
  "*, rooms(room_number, room_type_id, room_types(name)), guests(full_name, email, phone)";

// Errors from the change/cancel RPCs (008) carry SQLSTATE codes:
// 42501 not allowed, P0002 not found, 23P01 / P0001 room conflicts.
function sendChangeError(res, error) {
  if (error.code === "42501") return res.status(403).json({ error: error.message });
  if (error.code === "P0002") return res.status(404).json({ error: error.message });
  if (error.code === "23P01" || error.code === "P0001") {
    return res.status(409).json({ error: error.message });
  }
  return sendRpcError(res, error);
}

// Send an email without ever failing the request: logged on error, and
// awaited (with a cap) only on serverless, as explained in POST /.
async function deliverEmail(promise, ref, kind) {
  const send = promise.catch((e) =>
    console.warn(`[bookings] ${kind} email failed for ${ref}:`, e?.message || e)
  );
  if (isServerless) await withTimeout(send, EMAIL_TIMEOUT_MS, ref, kind);
}

// The guest-facing booking (get_booking_by_code shape) as the email
// module expects it: a booking row plus a room with its type.
function emailPartsFromGuestView(v) {
  return {
    booking: v,
    room: { room_number: v.room_number, room_types: { name: v.room_type } },
  };
}

// Dates and guest count shared by both change endpoints.
function validateChange(b, { allowPast }) {
  const dateError = validateDates(b.checkIn, b.checkOut, { allowPast });
  if (dateError) return dateError;
  const count = Number(b.guestsCount);
  if (!Number.isInteger(count) || count < 1) return "Number of guests must be at least 1.";
  if (b.specialRequests != null && typeof b.specialRequests !== "string") {
    return "Special requests must be text.";
  }
  if (typeof b.specialRequests === "string" && b.specialRequests.length > 1000) {
    return "Special requests can be at most 1000 characters.";
  }
  return null;
}

// ----- input validation ----------------------------------------------
// The RPC guarantees no double-booking; these checks just give clear
// messages for bad input. See lib/validate.js.

async function isStaff(req) {
  if (!req.user) return false;
  const { data } = await req.db.from("staff").select("id").eq("id", req.user.id).maybeSingle();
  return Boolean(data);
}

// POST /api/bookings  -> create a booking
// Works for guest checkout (no token), logged-in customers (token ->
// profile linked), and staff walk-ins (source: 'walk_in', roomId set).
router.post("/", async (req, res, next) => {
  try {
    const b = req.body || {};

    // Walk-ins and picking a specific room are staff-only; staff may
    // also skip the email and back-date a booking.
    const staffRequest = b.source === "walk_in" || b.roomId;
    const staff = staffRequest ? await isStaff(req) : false;
    if (staffRequest && !staff) {
      return res.status(403).json({ error: "Only staff can create walk-in bookings." });
    }

    const guestName = typeof b.guestName === "string" ? b.guestName.trim() : "";
    const guestEmail = typeof b.guestEmail === "string" ? b.guestEmail.trim() : "";
    if (!b.roomTypeId) return res.status(400).json({ error: "Please choose a room type." });
    if (!guestName) return res.status(400).json({ error: "Guest name is required." });
    if (!guestEmail && !staff) {
      return res.status(400).json({ error: "Email is required — it's how you'll receive and look up your booking." });
    }
    if (guestEmail && !EMAIL_RE.test(guestEmail)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }

    const dateError = validateDates(b.checkIn, b.checkOut, { allowPast: staff });
    if (dateError) return res.status(400).json({ error: dateError });

    const guestsCount = b.guestsCount == null ? 1 : Number(b.guestsCount);
    if (!Number.isInteger(guestsCount) || guestsCount < 1) {
      return res.status(400).json({ error: "Number of guests must be at least 1." });
    }
    const { data: roomType } = await req.db
      .from("room_types")
      .select("name, capacity")
      .eq("id", b.roomTypeId)
      .eq("is_active", true)
      .maybeSingle();
    if (!roomType) return res.status(400).json({ error: "That room type doesn't exist." });
    if (guestsCount > roomType.capacity) {
      return res.status(400).json({
        error: `${roomType.name} sleeps at most ${roomType.capacity} guest${roomType.capacity === 1 ? "" : "s"}.`,
      });
    }

    b.guestName = guestName;
    b.guestEmail = guestEmail || null;
    b.guestsCount = guestsCount;
    const { data, error } = await req.db.rpc("create_booking", {
      p_room_type_id: b.roomTypeId,
      p_check_in: b.checkIn,
      p_check_out: b.checkOut,
      p_guest_name: b.guestName,
      p_guest_email: b.guestEmail ?? null,
      p_guest_phone: b.guestPhone ?? null,
      p_guests_count: b.guestsCount ?? 1,
      p_special_requests: b.specialRequests ?? null,
      p_source: b.source ?? "online",
      p_room_id: b.roomId ?? null,
      p_profile_id: req.user ? req.user.id : null,
    });
    if (error) return sendRpcError(res, error);

    // Best-effort confirmation email. Either way the booking is already
    // committed, so a mail failure is logged and never surfaced.
    //
    // The dispatch strategy differs by environment:
    //   Long-lived server -> fire and forget. The guest gets their code
    //     instantly and the send finishes in the background.
    //   Serverless (Vercel) -> we must await. Once the response is sent
    //     the platform may freeze or kill the instance, so a detached
    //     promise would silently never run. deliverBookingEmail caps the
    //     wait so a hanging SMTP server can't stall the booking response.
    if (b.guestEmail) {
      const ref = data?.booking_code || data?.id;
      const send = sendBookingEmail(req.db, data, b.guestName, b.guestEmail).catch((e) =>
        console.warn(`[bookings] Confirmation email failed for ${ref}:`, e?.message || e)
      );
      if (isServerless) await withTimeout(send, EMAIL_TIMEOUT_MS, ref);
    }

    // Tell the UI whether a confirmation email was actually dispatched,
    // so it never claims "email sent" when SMTP isn't configured.
    res.status(201).json({ ...data, email_sent: Boolean(b.guestEmail && emailEnabled) });
  } catch (e) {
    next(e);
  }
});

// POST /api/bookings/lookup  -> retrieve one booking by code + email (PUBLIC)
// Replaces customer login: a guest finds their reservation using the
// booking code we gave them plus the email on the booking. The database
// RPC only returns a row when BOTH match, and only exposes safe fields.
router.post("/lookup", async (req, res, next) => {
  try {
    const { code, email } = req.body || {};
    if (!code || !email) {
      return res.status(400).json({ error: "Booking code and email are required." });
    }
    const { data, error } = await req.db.rpc("get_booking_by_code", {
      p_code: code,
      p_email: email,
    });
    if (error) return res.status(400).json({ error: error.message });
    if (!data) {
      // Same message whether the code is wrong or the email doesn't match,
      // so we don't reveal which codes exist.
      return res.status(404).json({ error: "No booking found for that code and email." });
    }
    res.json(data);
  } catch (e) {
    next(e);
  }
});

// ----- Guest self-service (code + email, no account) -----------------
// Both answer "not found" when code and email don't match, exactly like
// /lookup, so they can't be used to discover which codes exist.

// PATCH /api/bookings/manage  -> guest changes their own booking
// Body: { code, email, checkIn, checkOut, guestsCount, specialRequests?, guestPhone? }
router.patch("/manage", async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!b.code || !b.email) {
      return res.status(400).json({ error: "Booking code and email are required." });
    }
    const invalid = validateChange(b, { allowPast: false });
    if (invalid) return res.status(400).json({ error: invalid });

    const { data, error } = await req.db.rpc("guest_update_booking", {
      p_code: b.code,
      p_email: b.email,
      p_check_in: b.checkIn,
      p_check_out: b.checkOut,
      p_guests_count: Number(b.guestsCount),
      p_special_requests: b.specialRequests ?? null,
      p_guest_phone: typeof b.guestPhone === "string" ? b.guestPhone : null,
    });
    if (error) return sendChangeError(res, error);
    if (!data) return res.status(404).json({ error: "No booking found for that code and email." });

    const { booking, room } = emailPartsFromGuestView(data);
    await deliverEmail(
      sendBookingUpdateEmail(booking, room, data.guest_name, String(b.email).trim()),
      data.booking_code,
      "Update"
    );
    res.json({ ...data, email_sent: emailEnabled });
  } catch (e) {
    next(e);
  }
});

// POST /api/bookings/manage/cancel  -> guest cancels their own booking
// Body: { code, email }
router.post("/manage/cancel", async (req, res, next) => {
  try {
    const { code, email } = req.body || {};
    if (!code || !email) {
      return res.status(400).json({ error: "Booking code and email are required." });
    }
    const { data, error } = await req.db.rpc("guest_cancel_booking", {
      p_code: code,
      p_email: email,
    });
    if (error) return sendChangeError(res, error);
    if (!data) return res.status(404).json({ error: "No booking found for that code and email." });

    const { booking, room } = emailPartsFromGuestView(data);
    await deliverEmail(
      sendCancellationEmail({ ...booking, rooms: room }, data.guest_name, String(email).trim()),
      data.booking_code,
      "Cancellation"
    );
    res.json({ ...data, email_sent: emailEnabled });
  } catch (e) {
    next(e);
  }
});

// GET /api/bookings/calendar?from=&to=  (staff)
// Active bookings overlapping the window, for the admin calendar.
// Declared BEFORE "/" semantics don't clash, but kept explicit.
router.get("/calendar", requireStaff, async (req, res, next) => {
  try {
    const { from, to } = req.query;
    if (!from || !to) {
      return res.status(400).json({ error: "from and to are required" });
    }
    const { data, error } = await req.db
      .from("bookings")
      .select(
        "id, check_in, check_out, status, source, rooms(room_number), guests(full_name, phone)"
      )
      .in("status", ["pending", "confirmed", "checked_in"])
      .lte("check_in", to)
      .gte("check_out", from)
      .order("check_in");
    if (error) throw error;
    res.json(data);
  } catch (e) {
    next(e);
  }
});

// GET /api/bookings  -> list bookings
// RLS does the scoping automatically: staff see everything, a regular
// customer sees only their own.
router.get("/", requireAuth, async (req, res, next) => {
  try {
    const { data, error } = await req.db
      .from("bookings")
      .select(
        BOOKING_DETAIL
      )
      .order("check_in", { ascending: false });
    if (error) throw error;
    res.json(data);
  } catch (e) {
    next(e);
  }
});

// GET /api/bookings/:id  -> one booking, for the staff Booking Detail page
router.get("/:id", requireStaff, async (req, res, next) => {
  try {
    const { data, error } = await req.db
      .from("bookings")
      .select(BOOKING_DETAIL)
      .eq("id", req.params.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: "Booking not found." });
    res.json(data);
  } catch (e) {
    next(e);
  }
});

// PATCH /api/bookings/:id  -> staff change a booking
// Body: { checkIn, checkOut, guestsCount, specialRequests?, roomTypeId?,
//         roomId?, guestName?, guestEmail?, guestPhone?, notifyGuest? }
// Omitted guest fields stay as they are; "" clears email / phone.
// notifyGuest (default true) emails the guest the new details.
router.patch("/:id", requireStaff, async (req, res, next) => {
  try {
    const b = req.body || {};
    const invalid = validateChange(b, { allowPast: true });
    if (invalid) return res.status(400).json({ error: invalid });
    if (b.guestName !== undefined && !String(b.guestName).trim()) {
      return res.status(400).json({ error: "Guest name can't be empty." });
    }
    if (b.guestEmail && !EMAIL_RE.test(String(b.guestEmail).trim())) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }

    const { error } = await req.db.rpc("staff_update_booking", {
      p_booking_id: req.params.id,
      p_check_in: b.checkIn,
      p_check_out: b.checkOut,
      p_guests_count: Number(b.guestsCount),
      p_special_requests: b.specialRequests ?? null,
      p_room_type_id: b.roomTypeId || null,
      p_room_id: b.roomId || null,
      p_guest_name: b.guestName ?? null,
      p_guest_email: b.guestEmail ?? null,
      p_guest_phone: b.guestPhone ?? null,
    });
    if (error) return sendChangeError(res, error);

    const { data: booking, error: readError } = await req.db
      .from("bookings")
      .select(BOOKING_DETAIL)
      .eq("id", req.params.id)
      .single();
    if (readError) throw readError;

    const guestEmail = booking.guests?.email || null;
    const notify = b.notifyGuest !== false && Boolean(guestEmail);
    if (notify) {
      await deliverEmail(
        sendBookingUpdateEmail(booking, booking.rooms, booking.guests?.full_name, guestEmail),
        booking.booking_code || booking.id,
        "Update"
      );
    }
    res.json({ booking, email_sent: notify && emailEnabled });
  } catch (e) {
    next(e);
  }
});

// Only bookings that haven't started can be cancelled. A checked-in
// guest is checked out, not cancelled; finished stays are history.
const CANCELLABLE = ["pending", "confirmed"];

// POST /api/bookings/:id/cancel  -> cancel (owner or staff; enforced in RPC)
// Frees the room, then emails the guest a cancellation notice
// (best-effort, same rules as the confirmation email). Responds with the
// updated booking and whether an email was dispatched.
router.post("/:id/cancel", requireAuth, async (req, res, next) => {
  try {
    const { data: booking, error: readError } = await req.db
      .from("bookings")
      .select(BOOKING_DETAIL)
      .eq("id", req.params.id)
      .maybeSingle();
    if (readError) throw readError;
    // RLS hides other people's bookings, so "not found" also covers
    // "not yours" without revealing which it is.
    if (!booking) return res.status(404).json({ error: "Booking not found." });
    if (!CANCELLABLE.includes(booking.status)) {
      const label = String(booking.status).replace(/_/g, " ");
      return res.status(409).json({
        error: booking.status === "cancelled"
          ? "This booking is already cancelled."
          : `This booking is ${label}, so it can't be cancelled.`,
      });
    }

    const { error } = await req.db.rpc("cancel_booking", {
      p_booking_id: req.params.id,
    });
    if (error) {
      if (error.code === "42501") return res.status(403).json({ error: error.message });
      return sendRpcError(res, error);
    }

    const cancelled = { ...booking, status: "cancelled", updated_at: new Date().toISOString() };
    const guestEmail = booking.guests?.email || null;
    if (guestEmail) {
      await deliverEmail(
        sendCancellationEmail(cancelled, booking.guests?.full_name, guestEmail),
        booking.booking_code || booking.id,
        "Cancellation"
      );
    }

    res.json({ ok: true, booking: cancelled, email_sent: Boolean(guestEmail && emailEnabled) });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
