import assert from "node:assert/strict";
import { test } from "node:test";
import { performanceEntry, reminderEntry } from "./calendar-entries";
import { buildIcs, googleUrl, wallFromIso } from "./ics";
import type { Event, Venue } from "./types";

const event = {
  id: "roh--la-boheme", venueId: "roh", title: "La bohème; a, revival", url: "https://www.roh.org.uk/x?a=1",
  genre: "opera", people: [], description: "", performances: [], tags: [], runStart: "2027-01-01", runEnd: "2027-01-31",
} as Event;
const venue = { name: "Royal Opera House", address: "Bow St, London WC2E 9DD" } as Venue;

test("performance .ics is well formed", () => {
  const ics = buildIcs(performanceEntry(event, venue, { day: "2027-01-14", time: "23:00" }));
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/(^|[^\r])\n/.test(ics), "CRLF line endings only");
  for (const line of ics.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75, `line too long: ${line}`);
  const u = ics.replace(/\r\n /g, "");
  assert.match(u, /DTSTART;TZID=Europe\/London:20270114T230000/);
  assert.match(u, /DTEND;TZID=Europe\/London:20270115T013000/); // default 150 min, over midnight
  assert.match(u, /SUMMARY:La bohème\\; a\\, revival/);
  assert.match(u, /LOCATION:Royal Opera House\\, Bow St\\, London WC2E 9DD/);
  assert.match(u, /DESCRIPTION:Details and booking: https:\/\/www\.roh\.org\.uk/);
  assert.match(u, /BEGIN:VTIMEZONE/);
  assert.match(u, /TRIGGER:-PT120M/);
});

test("booking reminder and Google link", () => {
  const entry = reminderEntry(event, wallFromIso("2027-06-01T09:00:00Z"), true);
  assert.deepEqual(entry.start, { day: "2027-06-01", time: "10:00" }); // shown in BST
  assert.match(buildIcs(entry), /SUMMARY:Booking opens: La boh/);
  const q = new URL(googleUrl(entry)).searchParams;
  assert.equal(q.get("dates"), "20270601T100000/20270601T103000");
  assert.equal(q.get("ctz"), "Europe/London");
});
