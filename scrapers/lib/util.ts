import type { Event, Genre } from "../schema.js";

export function slugify(s: string): string {
  return s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "event";
}

export function makeId(venueId: string, slugOrTitle: string) {
  return `${venueId}--${slugify(slugOrTitle)}`;
}

/** Strip HTML, collapse whitespace, cut to ~maxLen on a sentence boundary. */
export function cleanText(html: string | undefined | null, maxLen = 500): string {
  if (!html) return "";
  let t = String(html).replace(/<br\s*\/?>/gi, " ").replace(/<\/p>/gi, " ").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&rsquo;|&#8217;/g, "’")
    .replace(/&lsquo;|&#8216;/g, "‘").replace(/&ldquo;|&#8220;/g, "“").replace(/&rdquo;|&#8221;/g, "”")
    .replace(/&ndash;|&#8211;/g, "–").replace(/&mdash;|&#8212;/g, "—").replace(/&hellip;/g, "…")
    .replace(/&[a-z]+;/g, " ").replace(/\s+/g, " ").trim();
  if (t.length <= maxLen) return t;
  const cut = t.slice(0, maxLen);
  const dot = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return dot > maxLen * 0.5 ? cut.slice(0, dot + 1) : cut.replace(/\s+\S*$/, "") + "…";
}

/** London UTC offset for a given local date (BST last Sun Mar → last Sun Oct). */
export function londonOffset(y: number, m: number, d: number, hh = 12): "+00:00" | "+01:00" {
  const lastSun = (month: number) => { const dt = new Date(Date.UTC(y, month + 1, 0)); return dt.getUTCDate() - dt.getUTCDay(); };
  const start = Date.UTC(y, 2, lastSun(2), 1), end = Date.UTC(y, 9, lastSun(9), 1);
  const t = Date.UTC(y, m - 1, d, hh);
  return t >= start && t < end ? "+01:00" : "+00:00";
}

/** Build an ISO string with London offset from local wall-clock parts. */
export function londonIso(date: string /* YYYY-MM-DD */, time = "19:30" /* HH:MM */): string {
  const [y, m, d] = date.split("-").map(Number);
  const [hh] = time.split(":").map(Number);
  return `${date}T${time.length === 5 ? time : time.slice(0, 5)}:00${londonOffset(y, m, d, hh)}`;
}

/** Convert any Date-parsable string or UTC ISO to London-offset ISO. */
export function toLondonIso(input: string | Date): string {
  const dt = typeof input === "string" ? new Date(input) : input;
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
    .formatToParts(dt).reduce<Record<string, string>>((a, p) => (a[p.type] = p.value, a), {});
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  return londonIso(date, `${parts.hour === "24" ? "00" : parts.hour}:${parts.minute}`);
}

/** Parse "£12 – £150", "From £15", "£25.50" → {min,max} */
export function parsePrice(s: string | undefined | null): { priceMin?: number; priceMax?: number } {
  if (!s) return {};
  if (/\bfree\b/i.test(s) && !/£\s*\d/.test(s)) return { priceMin: 0, priceMax: 0 };
  const nums = [...String(s).matchAll(/£\s*(\d+(?:\.\d{1,2})?)/g)].map((m) => Number(m[1]));
  if (!nums.length) return {};
  return { priceMin: Math.min(...nums), priceMax: Math.max(...nums) };
}

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
/** Parse "14 Jan 2027", "Tue 14 January 2027", "14 January" (year inferred: next occurrence). → YYYY-MM-DD */
export function parseUkDate(s: string, refYear?: number): string | undefined {
  const m = s.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?(?:,?\s+(\d{4}))?/);
  if (!m) return;
  const mon = MONTHS[m[2].slice(0, 4).toLowerCase()] ?? MONTHS[m[2].slice(0, 3).toLowerCase()];
  if (!mon) return;
  const now = new Date();
  let y = m[3] ? Number(m[3]) : refYear ?? now.getFullYear();
  if (!m[3] && !refYear) { const cand = new Date(y, mon - 1, Number(m[1])); if (cand.getTime() < now.getTime() - 60 * 86400_000) y++; }
  return `${y}-${String(mon).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
}

/** Guess genre from free text, with a venue fallback. Order matters. */
export function guessGenre(text: string, fallback: Genre): Genre {
  const t = text.toLowerCase();
  if (/\bballet\b/.test(t)) return "ballet";
  if (/\bopera\b|operetta|\bsoprano\b.*\brecital\b/.test(t)) return "opera";
  if (/\bdance\b|choreograph|\bdancers?\b/.test(t)) return "dance";
  if (/orchestra|symphony|concerto|quartet|sonata|recital|philharmonic|chamber|choir|piano|violin|cello|baroque|\bproms?\b/.test(t)) return "classical";
  if (/\bplay\b|\bdrama\b|playwright|\bcomedy\b|\btragedy\b|shakespeare/.test(t)) return "theatre";
  return fallback;
}

/** Finalise: dedupe/sort performances, fill runStart/runEnd, drop past events. */
export function finalise(e: Omit<Event, "runStart" | "runEnd"> & Partial<Pick<Event, "runStart" | "runEnd">>): Event | null {
  const perfs = [...new Map((e.performances ?? []).map((p) => [p.start, p])).values()].sort((a, b) => a.start.localeCompare(b.start));
  const runStart = e.runStart ?? perfs[0]?.start.slice(0, 10);
  const runEnd = e.runEnd ?? perfs.at(-1)?.start.slice(0, 10) ?? runStart;
  if (!runStart || !runEnd) return null;
  const today = new Date().toISOString().slice(0, 10);
  if (runEnd < today) return null;
  return { ...(e as Event), performances: perfs, runStart, runEnd };
}
