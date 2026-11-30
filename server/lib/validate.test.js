// Run with `npm test`. Pure checks — no database or network needed.
const test = require("node:test");
const assert = require("node:assert");
const { EMAIL_RE, validateDates } = require("./validate");

const future = (days) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

test("accepts a normal future stay", () => {
  assert.strictEqual(validateDates(future(10), future(12)), null);
});

test("rejects check-out on or before check-in", () => {
  assert.match(validateDates(future(10), future(10)), /after check-in/);
  assert.match(validateDates(future(12), future(10)), /after check-in/);
});

test("rejects past check-in unless allowPast (staff)", () => {
  assert.match(validateDates("2020-01-01", "2020-01-03"), /past/);
  assert.strictEqual(validateDates("2020-01-01", "2020-01-03", { allowPast: true }), null);
});

test("allows today's date (guests may be behind UTC)", () => {
  assert.strictEqual(validateDates(future(0), future(1)), null);
});

test("rejects malformed dates", () => {
  assert.match(validateDates("tomorrow", future(3)), /valid dates/);
  assert.match(validateDates(future(1), "2027-13-45"), /valid dates/);
  assert.match(validateDates(undefined, undefined), /valid dates/);
});

test("email pattern", () => {
  assert.ok(EMAIL_RE.test("guest@example.com"));
  assert.ok(!EMAIL_RE.test("not-an-email"));
  assert.ok(!EMAIL_RE.test("a@b"));
  assert.ok(!EMAIL_RE.test("spaces in@example.com"));
});
