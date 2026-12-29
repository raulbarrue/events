import { addDays, fmtMonth, fmtRun, isDay, london, weekendDays } from "./dates";
import { GENRES } from "./genres";
import type { Event, Genre, Performance } from "./types";
import { getVenue } from "./venues";

export interface Filters {
  /** "tonight" | "tomorrow" | "weekend" | "YYYY-MM-DD" */
  day: string;
  genres: Genre[];
  venues: string[];
  areas: string[];
  time: "" | "matinee" | "evening";
  maxPrice: number | null;
  timedOnly: boolean;
  q: string;
}

export const PRICE_CEILING = 100;

export function parseFilters(p: URLSearchParams): Filters {
  const list = (k: string) => (p.get(k) ?? "").split(",").filter(Boolean);
  const d = p.get("d") ?? "";
  const t = p.get("t");
  const max = Number(p.get("p"));
  return {
    day: d === "tomorrow" || d === "weekend" || isDay(d) ? d : "tonight",
    genres: list("g").filter((g): g is Genre => GENRES.includes(g as Genre)),
    venues: list("v"),
    areas: list("a"),
    time: t === "matinee" || t === "evening" ? t : "",
    maxPrice: p.has("p") && Number.isFinite(max) ? max : null,
    timedOnly: p.get("times") === "1",
    q: p.get("q") ?? "",
  };
}

export function toQuery(f: Filters): string {
  const p = new URLSearchParams();
  if (f.day !== "tonight") p.set("d", f.day);
  if (f.genres.length) p.set("g", f.genres.join(","));
  if (f.venues.length) p.set("v", f.venues.join(","));
  if (f.areas.length) p.set("a", f.areas.join(","));
  if (f.time) p.set("t", f.time);
  if (f.maxPrice !== null) p.set("p", String(f.maxPrice));
  if (f.timedOnly) p.set("times", "1");
  if (f.q) p.set("q", f.q);
  const s = p.toString().replace(/%2C/g, ",");
  return s ? `?${s}` : "";
}

/** Filters that live inside the filter sheet (genres and day have their own controls). */
export const sheetCount = (f: Filters) =>
  f.venues.length + f.areas.length + Number(!!f.time) + Number(f.maxPrice !== null) + Number(f.timedOnly) + Number(!!f.q.trim());

export function selectedDays(day: string, today: string): string[] {
  if (day === "tonight") return [today];
  if (day === "tomorrow") return [addDays(today, 1)];
  if (day === "weekend") return weekendDays(today);
  return [day];
}

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function matches(e: Event, f: Filters): boolean {
  const v = getVenue(e.venueId);
  if (f.genres.length && !f.genres.includes(e.genre)) return false;
  if (f.venues.length && !f.venues.includes(e.venueId)) return false;
  if (f.areas.length && !f.areas.includes(v.area)) return false;
  // Events without a listed price stay visible.
  if (f.maxPrice !== null && e.priceMin !== undefined && e.priceMin > f.maxPrice) return false;
  if (f.q.trim()) {
    const hay = plain([e.title, e.subtitle, e.company, v.name, ...e.people].filter(Boolean).join(" "));
    if (!plain(f.q).split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  return true;
}

export interface Slot { day: string; time: string; status: Performance["status"] }
export interface Listing { event: Event; slots: Slot[] }

export const slotsOf = (e: Event): Slot[] =>
  e.performances.map((p) => ({ ...london(p.start), status: p.status }))
    .sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time));

/**
 * Listings for the chosen day(s). Performances that started more than 30 minutes ago no
 * longer count. Events with approximate dates never appear in day views; they are returned
 * separately as `tba`.
 */
export function results(events: Event[], f: Filters, now: Date): { timed: Listing[]; untimed: Event[]; tba: Event[] } {
  const today = london(now).day;
  const days = selectedDays(f.day, today);
  const c = london(new Date(now.getTime() - 30 * 60_000));
  const cutoff = c.day + c.time;
  const timed: Listing[] = [];
  const untimed: Event[] = [];
  const tba: Event[] = [];
  for (const event of events) {
    if (!matches(event, f)) continue;
    if (event.datesApproximate) {
      if (!f.timedOnly && !f.time && event.runEnd >= today) tba.push(event);
      continue;
    }
    if (event.performances.length === 0) {
      if (!f.timedOnly && !f.time && days.some((d) => d >= event.runStart && d <= event.runEnd)) untimed.push(event);
      continue;
    }
    const slots = slotsOf(event).filter(
      (s) => days.includes(s.day) && s.day + s.time >= cutoff && (!f.time || (f.time === "matinee" ? s.time < "17:00" : s.time >= "17:00")),
    );
    if (slots.length) timed.push({ event, slots });
  }
  const key = (l: Listing) => l.slots[0].day + l.slots[0].time;
  timed.sort((a, b) => key(a).localeCompare(key(b)) || a.event.title.localeCompare(b.event.title));
  untimed.sort((a, b) => a.runEnd.localeCompare(b.runEnd) || a.title.localeCompare(b.title));
  tba.sort((a, b) => a.runStart.localeCompare(b.runStart) || a.title.localeCompare(b.title));
  return { timed, untimed, tba };
}

/** Events still to come, soonest first. */
export function upcoming(events: Event[], today: string): Event[] {
  const next = (e: Event) => slotsOf(e).find((s) => s.day >= today)?.day ?? (e.runStart > today ? e.runStart : today);
  return events.filter((e) => e.runEnd >= today)
    .map((e) => ({ e, k: next(e) }))
    .sort((a, b) => a.k.localeCompare(b.k) || a.e.title.localeCompare(b.e.title))
    .map((x) => x.e);
}

export const runLabel = (e: Event, today: string) =>
  e.datesApproximate ? `Dates TBA · ${fmtMonth(e.runStart)}` : fmtRun(e.runStart, e.runEnd, today);

/** £15, £19.50 */
const gbp = (n: number) => `£${Number.isInteger(n) ? n : n.toFixed(2)}`;

export function priceLabel(e: Event): string {
  if (e.priceMin === undefined) return "";
  if (e.priceMin === 0) return e.priceMax ? `Free – ${gbp(e.priceMax)}` : "Free";
  return `From ${gbp(e.priceMin)}`;
}

export function priceRange(e: Event): string {
  if (e.priceMin === undefined) return "See venue for prices";
  if (e.priceMax !== undefined && e.priceMax > e.priceMin) return `${e.priceMin === 0 ? "Free" : gbp(e.priceMin)} – ${gbp(e.priceMax)}`;
  if (e.priceMin === 0) return "Free";
  return e.priceMax === undefined ? `From ${gbp(e.priceMin)}` : gbp(e.priceMin);
}

export function highlightTag(e: Event, today: string): string | null {
  if (!e.datesApproximate && e.runEnd >= today && e.runEnd <= addDays(today, 7) && e.runStart < addDays(e.runEnd, -7)) return "Last chance";
  if (e.tags.includes("premiere")) return "Premiere";
  if (e.tags.includes("free")) return "Free";
  if (e.tags.includes("family")) return "Family";
  return null;
}
