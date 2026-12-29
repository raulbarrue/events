import assert from "node:assert/strict";
import { test } from "node:test";
import { parseFilters, results, runLabel } from "./filters";
import type { Event } from "./types";

const base = { venueId: "roh", genre: "opera", url: "https://x.org", people: [], tags: [], description: "", performances: [] };
const make = (id: string, extra: Partial<Event>) => ({ ...base, id: `roh--${id}`, title: id, runStart: "2027-01-01", runEnd: "2027-01-31", ...extra }) as Event;
const events = [
  make("early", { performances: [{ start: "2027-01-10T14:00:00+00:00", status: "available" }] }),
  make("late", { performances: [{ start: "2027-01-10T19:30:00+00:00", status: "available" }] }),
  make("run-only", {}),
  make("vague", { datesApproximate: true }),
];
const now = new Date("2027-01-10T14:31:00Z");

test("tonight drops started shows and keeps vague dates out of day views", () => {
  const r = results(events, parseFilters(new URLSearchParams()), now);
  assert.deepEqual(r.timed.map((l) => l.event.title), ["late"]);
  assert.deepEqual(r.untimed.map((e) => e.title), ["run-only"]);
  assert.deepEqual(r.tba.map((e) => e.title), ["vague"]);
  assert.equal(runLabel(events[3], "2027-01-10"), "Dates TBA · January 2027");
});
