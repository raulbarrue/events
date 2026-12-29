// LSO St Luke's: lso.co.uk What's On filtered by location, then each concert page (plain GETs).
import * as cheerio from "cheerio";
import pLimit from "p-limit";
import type { Scraper, Event, Performance } from "../schema.js";
import { getDom } from "../lib/http.js";
import { makeId, cleanText, londonIso, parseUkDate, finalise } from "../lib/util.js";

const BASE = "https://www.lso.co.uk";

interface Card { url: string; title: string; series: string; date: string; button: string }

async function listing(): Promise<Card[]> {
  const cards: Card[] = [];
  let pages = 1;
  for (let page = 1; page <= pages && page <= 15; page++) {
    const $ = await getDom(`${BASE}/whats-on/${page > 1 ? `page/${page}/` : ""}?location=lso-st-lukes`);
    if (page === 1) {
      $('a[href*="/whats-on/page/"]').each((_, a) => {
        pages = Math.max(pages, Number($(a).attr("href")!.match(/page\/(\d+)/)?.[1] ?? 1));
      });
    }
    $(".c-event-card").each((_, el) => {
      const c = $(el);
      const url = c.find("a.c-event-card__link").attr("href");
      if (!url) return;
      const text = (s: string) => c.find(s).first().text().replace(/\s+/g, " ").trim();
      cards.push({ url, title: text(".c-event-card__title"), series: text(".c-event-card__subtitle"), date: text(".c-event-card__date"), button: text(".c-btn--book") });
    });
  }
  return cards;
}

/** Lectures, children's activities, workshops. */
const BAD_CARD = /gresham|lecture|under[- ]5|storytelling|workshop|composers[’'] scheme|\btour\b|\btalk\b/i;
/** Jazz, pop, world music and improvisation / installation nights, judged on the venue's own blurb. */
const BAD_BLURB = /\bjazz\b|qawwali|\bsufi\b|soulful|improvisation|live painting|\bfolk (singer|band|music group)/i;
const ENSEMBLE = /orchestra|sinfonia|ensemble|quartet|quintet|trio|collective|singers|choir|consort|scholars|\bduo\b|figure|tangram/i;

/** "12.30pm" / "7pm" -> "12:30" */
function to24(h: string, m: string | undefined, ap: string) {
  return `${String((Number(h) % 12) + (ap.toLowerCase() === "pm" ? 12 : 0)).padStart(2, "0")}:${m ?? "00"}`;
}

async function detail(card: Card): Promise<Event | null> {
  const $ = await getDom(card.url);
  const venue = $(".c-event-masthead__venue").first().text().trim();
  if (venue && !/st luke/i.test(venue)) return null;

  const paragraphs = $(".c-event-description p").not(".smaller-p").map((_, p) => $(p).text().replace(/\s+/g, " ").trim()).get().filter(Boolean);
  const meta = $('meta[property="og:description"]').attr("content") ?? "";
  if (BAD_BLURB.test(`${card.title} ${meta} ${paragraphs.join(" ").slice(0, 500)}`)) return null;
  const sentences = paragraphs.slice(0, 2).join(" ").split(/(?<=[.!?]["’”)]?)(?<!\b(?:No|Op|St|Mr|Dr)\.)\s+/);
  const description = cleanText(sentences.slice(0, 3).join(" ") || meta, 500);

  const date = parseUkDate(card.date);
  if (!date) return null;
  const status = /sold ?out/i.test(card.button) ? "soldout" : /book|no ticket/i.test(card.button) ? "available" : "unknown";
  const performances: Performance[] = [...card.date.matchAll(/(\d{1,2})(?:[.:](\d{2}))?\s*(am|pm)/gi)]
    .map((m) => ({ start: londonIso(date, to24(m[1], m[2], m[3])), status }));

  // Programme block: <strong>Composer</strong><br>Work ... <strong>Performer</strong> instrument
  const details = $(".c-event-details").first();
  const composers: string[] = [], performers: string[] = [];
  let company: string | undefined;
  details.find("p").each((_, p) => {
    if (/^\s*(doors|the concert will|discounts)/i.test($(p).text())) return false; // programme ends here
    if (/£/.test($(p).text())) return false;
    // The markup is hand-written (bold tags straddle <br>s), so work line by line with bold markers \x01 \x02.
    const marked = ($(p).html() ?? "").replace(/\s+/g, " ").replace(/<br[^>]*>/g, "\n")
      .replace(/<(strong|b)(\s[^>]*)?>/g, "\x01").replace(/<\/(strong|b)>/g, "\x02");
    const lines = cheerio.load(marked, null, false).text()
      .replace(/\x01([ \t]*)\n/g, "\n\x01").replace(/\n([ \t]*)\x02/g, "\x02\n")
      .replace(/\x02([ \t\xa0]*)\x01/g, "$1").split("\n").map((l) => l.trim()).filter(Boolean);
    lines.forEach((line, i) => {
      const m = line.match(/^\x01([^\x02]*)\x02?(.*)$/);
      if (!m) return;
      const name = m[1].replace(/\s+/g, " ").trim().replace(/\s+arr\.?\s.*$/i, "").replace(/:$/, "");
      if (!name || name.length > 60 || /^(interval|the |new work|presented|programme|first|second)/i.test(name)) return;
      const rest = m[2].replace(/[\x01\x02]/g, "").trim();
      const workFollows = lines[i + 1] !== undefined && !lines[i + 1].startsWith("\x01");
      if (ENSEMBLE.test(name)) company ??= name;
      else if (/^[a-z]/.test(rest)) performers.push(name); // "Jane Doe violin"
      else if (rest || workFollows) composers.push(name);
      else performers.push(name);
    });
  });
  // Prose form: "New music from <strong>A</strong>, <strong>B</strong> and <strong>C</strong>".
  const prose = details.find("p").first();
  if (!composers.length && !performers.length && /^\s*new (music|works?) (from|by)/i.test(prose.text())) {
    prose.find("strong").each((_, s) => { composers.push($(s).text().trim()); });
  }
  const comp = [...new Set(composers)];

  const text = details.text();
  const beforeTickets = text.split(/concessions?|\n\s*Tickets\s*\n/i);
  // Ticket lines: "£17.50 (£16 + £1.50 fee ...)" -> drop the bracketed breakdown.
  const prices = [...text.replace(/\([^)]*\)/g, "").matchAll(/£\s*(\d+(?:\.\d\d)?)/g)].map((m) => Number(m[1]));
  const free = /free entry|no ticket required/i.test(`${card.button} ${beforeTickets.join(" ")}`);

  const end = text.match(/finish(?:es)? at approximately (\d{1,2})(?:[.:](\d{2}))?\s*(am|pm)/i);
  let duration = 0;
  if (end && performances.length === 1) {
    const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    duration = mins(to24(end[1], end[2], end[3])) - mins(performances[0].start.slice(11, 16));
  }

  const tags: string[] = [];
  if (free) tags.push("free");
  if (/relaxed/i.test(card.title)) tags.push("relaxed");
  if (/\b(world|uk|london|european) premiere/i.test(text)) tags.push("premiere");

  const image = $('meta[property="og:image"]').attr("content")?.replace("resize=150%2C150", "resize=960%2C600");
  return finalise({
    id: makeId("lso-st-lukes", new URL(card.url).pathname.split("/").filter(Boolean).pop()!),
    venueId: "lso-st-lukes",
    title: card.title,
    subtitle: comp.length ? comp.slice(0, 4).join(", ") : card.series || undefined,
    genre: "classical",
    space: $(".c-event-masthead__pretitle").first().text().trim() || undefined,
    company,
    people: [...new Set([...comp.slice(0, 4), ...performers])].slice(0, 8),
    description,
    image,
    url: card.url,
    performances,
    runStart: performances.length ? undefined : date,
    runEnd: performances.length ? undefined : date,
    priceMin: free ? 0 : prices.length ? Math.min(...prices) : undefined,
    priceMax: free ? 0 : prices.length ? Math.max(...prices) : undefined,
    durationMins: duration > 0 ? duration : undefined,
    tags,
  });
}

const scraper: Scraper = {
  venueId: "lso-st-lukes",
  async scrape() {
    const cards = await listing();
    if (!cards.length) throw new Error("lso-st-lukes: no events found on listing pages");
    const limit = pLimit(4);
    let failed = 0;
    const events = await Promise.all(cards.filter((c) => !BAD_CARD.test(`${c.title} ${c.series}`)).map((c) => limit(() => detail(c).catch((e) => {
      failed++;
      console.warn(`lso-st-lukes: ${c.url}: ${e.message}`);
      return null;
    }))));
    if (failed > cards.length / 4) throw new Error(`lso-st-lukes: ${failed}/${cards.length} detail fetches failed`);
    return events.filter((e): e is Event => e !== null);
  },
};
export default scraper;
