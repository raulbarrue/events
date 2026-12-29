import type { Scraper, Event, Performance } from "../schema.js";
import * as cheerio from "cheerio";
import { get, sleep } from "../lib/http.js";
import { makeId, cleanText, londonIso, parsePrice, parseUkDate, finalise } from "../lib/util.js";

const BASE = "https://www.thecockpit.org.uk";
// Judged on title + strapline, so these never cost a detail-page request.
const SKIP_LISTING = /jazz|re-enchant|new stuff|family shakespeare|theatre in the pound|scratch|sacred|kirtan|\braa?gas?\b|poetry|poetic experiments|comedy|talking about|circus|open mic|camden fringe|workshop/i;
// Judged on the full blurb: stand-up, poetry sets and new-writing showcases/readings.
const SKIP_BODY = /stand-?up|\bpoet\b|showcase|rehearsed reading|scratch night/i;

/** robots.txt asks for Crawl-delay: 10. Pause only after a real request (cache hits are instant). */
async function politeGet(url: string) {
  const t = Date.now();
  const html = await get(url);
  if (Date.now() - t > 100) await sleep(10_000);
  return cheerio.load(html);
}

/** Parse lines like "Wednesday 13 to Saturday 16 January 2027 - 7:00pm". Anything unclear is ignored. */
function parseTimes(lines: string[], runStart: string, runEnd: string): Performance[] {
  const out: Performance[] = [];
  const day = "(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day";
  const re = new RegExp(`^(Plus (?:a )?matinees?[^-–]*? on )?(${day} \\d{1,2}(?: (?:to|and) ${day} \\d{1,2})?) ([A-Z][a-z]+)(?:,? (\\d{4}))?\\s*[-–]\\s*(.+)$`);
  for (const line of lines) {
    const m = line.match(re);
    // School-only shows are not bookable by the public.
    if (!m || /schools/i.test(line)) continue;
    const [, matinee, days, month, year, rest] = m;
    const parts = [...days.matchAll(new RegExp(`(${day}) (\\d{1,2})`, "g"))];
    const dates: string[] = [];
    let consistent = true;
    for (const [, weekday, num] of parts) {
      const date = parseUkDate(`${num} ${month}`, Number(year ?? runStart.slice(0, 4)));
      // Skip typos where the weekday and date disagree.
      if (!date || new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(new Date(date)) !== weekday) { consistent = false; break; }
      dates.push(date);
    }
    if (!consistent || !dates.length) continue;
    if (/ to /.test(days)) {
      const last = dates.pop()!;
      for (let d = new Date(dates[0]).getTime() + 86400_000; d <= new Date(last).getTime(); d += 86400_000)
        dates.push(new Date(d).toISOString().slice(0, 10));
    }
    for (const t of rest.matchAll(/(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?m/gi)) {
      const hhmm = `${String((Number(t[1]) % 12) + (t[3].toLowerCase() === "p" ? 12 : 0)).padStart(2, "0")}:${t[2] ?? "00"}`;
      for (const date of dates) if (date >= runStart && date <= runEnd)
        out.push({ start: londonIso(date, hhmm), status: "unknown", ...(matinee ? { note: "Matinee" } : {}) });
    }
  }
  return out;
}

const scraper: Scraper = {
  venueId: "cockpit",
  async scrape() {
    const home = await politeGet(`${BASE}/`);
    const items = home(".view-frontage .views-row").toArray().map((row) => {
      const r = home(row);
      const link = r.find("a.boxlink");
      return {
        path: link.attr("href") ?? "",
        title: cleanText(link.text(), 200),
        tagline: cleanText(r.find(".cover > p").first().text(), 200),
        runStart: r.find(".date-display-start, .date-display-single").attr("content")?.slice(0, 10),
        runEnd: r.find(".date-display-end, .date-display-single").attr("content")?.slice(0, 10),
      };
    });
    if (!items.length) throw new Error("cockpit: no listings found");

    const events: Event[] = [];
    for (const it of items) {
      if (!it.path.startsWith("/show/") || !it.runStart || SKIP_LISTING.test(`${it.title} ${it.tagline} ${it.path}`)) continue;
      const $ = await politeGet(BASE + it.path);
      const body = $(".field-name-body").first();
      body.find("br").replaceWith("\n");
      body.find("p, div, hr, h2, h3").append("\n");
      const lines = body.text().split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
      if (SKIP_BODY.test(lines.join(" "))) continue;

      const runEnd = it.runEnd ?? it.runStart;
      // Listing titles are truncated; the page heading is complete.
      const title = cleanText($("#page-title").text(), 200);
      const opera = /\boperas?\b/i.test(`${title} ${it.tagline}`);
      const company = lines.map((l) => l.match(/^(?:Produced and p[a-z]+ted by|Presented by)\s+(.{3,80})$/i)?.[1]).find(Boolean);
      const people = lines.map((l) => l.match(/^(?:(?:Written|Adapted|Directed)(?: and Directed)? )?[Bb]y:? ([A-Z][\p{L}’'-]+(?: [A-Z][\p{L}’'-]+){1,2})$/u)?.[1]).filter((x): x is string => !!x);
      const blurb = lines.filter((l) => l.length > 70 && !/^(Produced|Presented|http|Plus |Every performance|From the Director)|^['"“‘★]/.test(l)).slice(0, 3).join(" ");
      const run = $(".field-name-field-running-time .field-item").text().match(/^\s*(?:(\d+)\s*(?:hours?|hrs?))?[\s,and]*(?:(\d+)\s*min)?/i);
      const durationMins = run ? Number(run[1] ?? 0) * 60 + Number(run[2] ?? 0) : 0;

      const event = finalise({
        id: makeId("cockpit", it.path.slice("/show/".length)),
        venueId: "cockpit",
        title,
        subtitle: it.tagline || undefined,
        genre: opera ? "opera" : "theatre",
        company,
        people: [...new Set(people)].slice(0, 8),
        description: cleanText(blurb, 500),
        image: $(".views-field-field-eventimage img").attr("src") || undefined,
        url: BASE + it.path,
        performances: parseTimes(lines, it.runStart, runEnd),
        runStart: it.runStart,
        runEnd,
        ...parsePrice($(".views-field-field-ticketprice").first().text()),
        durationMins: durationMins || undefined,
        tags: [],
      });
      if (event) events.push(event);
    }
    return events;
  },
};
export default scraper;
