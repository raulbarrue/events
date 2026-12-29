// Source: server-rendered HTML. The PERFORMANCES section of /whats-on/ lists productions per playhouse;
// each production page has a "Dates & Tickets" list with dated times. get() honours the site's Crawl-delay.
import * as cheerio from "cheerio";
import type { Scraper, Event, Performance, Genre } from "../schema.js";
import { get } from "../lib/http.js";
import { makeId, cleanText, londonIso, parsePrice, finalise } from "../lib/util.js";

const BASE = "https://www.shakespearesglobe.com";
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const OUT_OF_SCOPE = /\b(tour|workshop|talk|course|lecture|exhibition|cpd|screening|demonstration)\b/i;

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

/** "THU 10 JUNE" has no year: pick the first upcoming year whose weekday matches. */
function listingDate(text: string): string | undefined {
  const m = text.trim().toUpperCase().match(/^([A-Z]{3})\w*\s+(\d{1,2})\s+([A-Z]{3})/);
  if (!m) return;
  const month = MONTHS.indexOf(m[3]);
  if (month < 0) return;
  const now = new Date();
  const earliest = now.getTime() - 60 * 86400_000;
  for (let y = now.getUTCFullYear() - 1; y <= now.getUTCFullYear() + 2; y++) {
    const d = new Date(Date.UTC(y, month, Number(m[2])));
    if (d.getTime() >= earliest && DAYS[d.getUTCDay()] === m[1]) return d.toISOString().slice(0, 10);
  }
}

function time24(text: string): string | undefined {
  const m = text.match(/(\d{1,2})[.:](\d{2})\s*(AM|PM)/i);
  if (!m) return;
  const h = (Number(m[1]) % 12) + (m[3].toUpperCase() === "PM" ? 12 : 0);
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

/**
 * Start times this production normally uses on `date`'s weekday with `count` shows that day.
 * Only returned when at least two fully timed days exist and they all agree.
 */
function usualTimes(days: Map<string, (Performance | null)[]>, date: string, count: number): string[] | undefined {
  const weekday = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay();
  const patterns: string[] = [];
  for (const [d, slots] of days) {
    if (d === date || weekday(d) !== weekday(date) || slots.length !== count || slots.includes(null)) continue;
    patterns.push(slots.map((p) => p!.start.slice(11, 16)).join(","));
  }
  return patterns.length >= 2 && new Set(patterns).size === 1 ? patterns[0].split(",") : undefined;
}

async function production(url: string, title: string, space: string, image: string | undefined, blurb: string): Promise<Event | null> {
  const $ = cheerio.load(await get(url));

  const performances: Performance[] = [];
  // Slots per date in page order; `null` = sold out, which the site publishes without a time.
  const days = new Map<string, (Performance | null)[]>();
  $("#book .c-event-listing").each((_, el) => {
    const date = listingDate($(el).find(".c-event-listing__date").text());
    if (!date) return;
    $(el).find(".c-time-slot").each((_, slot) => {
      const $s = $(slot);
      const time = time24($s.find(".c-event-listing__btn-wrapper a").text());
      const soldOut = /sold out/i.test($s.find(".c-event-listing__sold-out-label").text());
      if (!time && !soldOut) return;
      const note = $s.find("[data-simpletooltip-text]").map((_, b) => $(b).attr("data-simpletooltip-text")).get().join(", ");
      const day = days.get(date) ?? [];
      days.set(date, day);
      day.push(time ? {
        start: londonIso(date, time),
        status: soldOut ? "soldout" : /limited/i.test($s.find(".c-event-listing__limited-label").text()) ? "limited" : "available",
        ...(note ? { note } : {}),
      } : null);
    });
  });
  for (const [date, slots] of days) {
    performances.push(...slots.filter((p): p is Performance => !!p));
    if (!slots.includes(null)) continue;
    const times = usualTimes(days, date, slots.length);
    // Every timed slot must sit where the usual pattern puts it, else the pattern is not trusted.
    if (!times || slots.some((p, i) => p && p.start.slice(11, 16) !== times[i])) continue;
    slots.forEach((p, i) => {
      if (!p) performances.push({ start: londonIso(date, times[i]), status: "soldout", note: "Time as usual" });
    });
  }

  const credits: { role: string; name: string }[] = $(".c-col-bio-single").map((_, el) => ({
    role: clean($(el).find(".c-col-bio__role").text()),
    name: clean($(el).find(".c-col-bio__name").text()).replace(/\s+(CDG|CDA)$/, ""),
  })).get();
  const named = (re: RegExp) => credits.filter((c) => re.test(c.role) && c.name).map((c) => c.name);
  const writers = named(/^(writer|playwright|book and lyrics)\b/i);
  const people = [...new Set([...writers, ...named(/^(director|composer)\b/i)])].slice(0, 8);

  const bodyText = clean($("main").text());
  const running = bodyText.match(/Running time\s*(?:approximately\s*)?(?:(\d)\s*hours?)?\s*(?:(?:and\s*)?(\d{1,2})\s*min)?/i);
  const duration = running ? Number(running[1] ?? 0) * 60 + Number(running[2] ?? 0) : 0;
  const header = bodyText.match(/Prices:\s*£[\d.]+\s*-\s*£[\d.]+/)?.[0];

  const desc = $('meta[name="description"]').attr("content") || blurb;
  const tags: string[] = [];
  if (/world premiere/i.test(desc)) tags.push("premiere");
  if (/whole family|family show/i.test(desc)) tags.push("family");

  const genre: Genre = /\bopera\b/i.test(title) ? "opera" : /concert|recital|ensemble|baroque|candlelit music/i.test(title) ? "classical" : "theatre";

  // Fallback run dates, used only when no timed performances are published.
  let run: { runStart?: string; runEnd?: string } = {};
  if (!performances.length) {
    const dates = $("#book .c-event-listing__date").map((_, el) => listingDate($(el).text())).get().filter(Boolean).sort();
    run = { runStart: dates[0], runEnd: dates.at(-1) };
  }

  return finalise({
    id: makeId("globe", new URL(url).pathname.split("/").filter(Boolean).at(-1)!),
    venueId: "globe",
    title,
    ...(writers.length ? { subtitle: writers.join(", ") } : {}),
    genre,
    space,
    people,
    description: cleanText(desc, 500),
    image,
    url,
    performances,
    ...run,
    ...parsePrice(header),
    ...(duration ? { durationMins: duration } : {}),
    tags,
  });
}

const scraper: Scraper = {
  venueId: "globe",
  async scrape() {
    const $ = cheerio.load(await get(`${BASE}/whats-on/`));
    const cards = new Map<string, { title: string; space: string; image?: string; blurb: string }>();
    // Walk headings and cards in document order, keeping only the PERFORMANCES section.
    let inPerformances = false;
    let space = "";
    $(".c-container-header__title, .c-container-title, .c-event-card").each((_, el) => {
      const $el = $(el);
      if ($el.hasClass("c-container-header__title")) inPerformances = /performances/i.test($el.text());
      else if ($el.hasClass("c-container-title")) space = clean($el.text());
      else if (inPerformances) {
        const a = $el.find(".c-event-card__cover-link");
        const url = a.attr("href");
        const title = clean(a.text());
        if (!url || !title || OUT_OF_SCOPE.test(title)) return;
        cards.set(url, {
          title, space,
          image: $el.find(".c-event-card__img img").attr("src")?.replace(/&gravity$/, ""),
          blurb: clean($el.find(".c-event-card__description").text()),
        });
      }
    });
    if (!cards.size) throw new Error("globe: no productions found on /whats-on/");

    const events: Event[] = [];
    for (const [url, c] of cards) {
      const e = await production(url, c.title, c.space, c.image, c.blurb);
      if (e) events.push(e);
    }
    return events;
  },
};
export default scraper;
