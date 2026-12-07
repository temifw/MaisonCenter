// Run with `npm test`. Pure checks — no SMTP or network needed.
const test = require("node:test");
const assert = require("node:assert");
const {
  buildCancellationHtml,
  buildCancellationText,
  buildCancellationSubject,
} = require("./emailTemplate");

const data = (over = {}) => ({
  guestName: "Ada <script>",
  guestEmail: "ada@example.com",
  bookingCode: "MC-7K4PQ9RD",
  roomType: "Deluxe King",
  roomNumber: "204",
  checkIn: "2027-03-10",
  checkOut: "2027-03-12",
  guestsCount: 2,
  hotel: { name: "Maison Center", address: "", phone: "", email: "hi@example.com", siteUrl: "https://example.com" },
  ...over,
});

test("cancellation subject names the booking code", () => {
  assert.strictEqual(buildCancellationSubject(data()), "Booking cancelled — Maison Center — MC-7K4PQ9RD");
});

test("cancellation text includes the stay and a rebooking link", () => {
  const text = buildCancellationText(data());
  assert.match(text, /MC-7K4PQ9RD has been cancelled/);
  assert.match(text, /Deluxe King \(Room 204\)/);
  assert.match(text, /https:\/\/example\.com\/book/);
});

test("cancellation HTML escapes guest-supplied text", () => {
  const html = buildCancellationHtml(data());
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("Ada &lt;script&gt;"));
});

const { buildSubject, buildText, buildHtml } = require("./emailTemplate");

test("update email uses 'updated' wording, confirmation does not", () => {
  const base = { ...data(), status: "confirmed", totalPrice: 240, currency: "$", specialRequests: "" };
  assert.match(buildSubject({ ...base, kind: "updated" }), /^Booking updated/);
  assert.match(buildSubject(base), /^Booking confirmed/);
  assert.match(buildText({ ...base, kind: "updated" }), /has been updated/);
  assert.match(buildHtml({ ...base, kind: "updated" }), /Reservation Updated/);
  assert.doesNotMatch(buildHtml(base), /Reservation Updated/);
});
