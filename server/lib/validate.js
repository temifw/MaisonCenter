// =====================================================================
// validate.js — shared input checks for booking-related routes.
//
// The database RPCs are the real guarantee (no double-booking, no
// reversed ranges). These checks exist to reject bad input early with
// a clear message instead of a raw Postgres error.
// =====================================================================

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(s) {
  return typeof s === "string" && DATE_RE.test(s) && !Number.isNaN(Date.parse(s));
}

// Earliest allowed check-in. Guests may be up to a day behind UTC (the
// server's clock), so "yesterday in UTC" is the safe floor for "today".
function earliestCheckIn() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// Returns an error message, or null when the dates are usable.
function validateDates(checkIn, checkOut, { allowPast = false } = {}) {
  if (!isValidDate(checkIn) || !isValidDate(checkOut)) {
    return "Check-in and check-out must be valid dates (YYYY-MM-DD).";
  }
  if (checkOut <= checkIn) return "Check-out must be after check-in.";
  if (!allowPast && checkIn < earliestCheckIn()) return "Check-in can't be in the past.";
  return null;
}

module.exports = { EMAIL_RE, validateDates };
