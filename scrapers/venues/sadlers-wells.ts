import type { Scraper, Event, Performance } from "../schema.js";
import type { Genre } from "../schema.js";
import { get } from "../lib/http.js";
import { makeId, cleanText, londonIso, finalise } from "../lib/util.js";
import * as cheerio from "cheerio";
import pLimit from "p-limit";

const BASE = "https://www.sadlerswells.com/whats-on/";
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

// Out of scope: classes/clubs, panto, musicals, magic, variety and wrestling shows.
const EXCLUDE = /^(culture-club|family-freestyle|pwc-panto|singin-in-the-rain|arturo-brachetti|mythos-ragnarok|thisispopbaby-wake)|workshop|class|tour-of|talk/;
// balletBoyz/balletLORENT are contemporary dance companies despite their names.
const BALLET = /english national ballet|northern ballet|scottish ballet|royal ballet|birmingham royal|children.s ballet/i;
const THEATRE = /^ballet-shoes/;

interface Card { slug: string; name: string; dates: string; space: string; image?: string }

async function listCards(): Promise<Card[]> {
  const cards = new Map<string, Card>();
  for (let page = 1; page <= 12; page++) {
    let html: string;
    try { html = await get(page === 1 ? BASE : `${BASE}page/${page}/`, { retries: page === 1 ? 2 : 0 }); }
    catch (e) { if (page === 1 || !String(e).includes("404")) throw e; break; }
    const $ = cheerio.load(html);
    const found = $(".c-event-card");
    if (!found.length) break;
    found.each((_, el) => {
      const slug = $(el).find("a.c-event-card__cover-link").attr("href")?.match(/\/whats-on\/([^/]+)\/$/)?.[1];
      if (!slug || cards.has(slug)) return;
      const img = $(el).find("img").first();
      const src = (img.attr("data-srcset") ?? img.attr("src") ?? "").split(/[?\s]/)[0];
      cards.set(slug, {
        slug,
        name: squash($(el).find(".c-event-card__title").text()),
        dates: squash($(el).find(".c-event-card__daterange").text()),
        space: squash($(el).find(".c-event-card__location").first().text()),
        image: src.startsWith("http") ? `${src}?resize=960%2C960` : undefined,
      });
    });
  }
  return [...cards.values()];
}

/** "29 December – 3 January 2027" (the year printed belongs to the END date). */
function runRange(s: string): { runStart?: string; runEnd?: string } {
  const parts = s.split(/\s*[–-]\s*/);
  const last = parts.at(-1)!.match(/(\d{1,2}) (\w+) (\d{4})/);
  if (!last) return {};
  const em = MONTHS.indexOf(last[2].toLowerCase()) + 1, ey = Number(last[3]);
  const runEnd = iso(ey, em, Number(last[1]));
  if (parts.length === 1) return { runStart: runEnd, runEnd };
  const first = parts[0].match(/(\d{1,2})(?: (\w+))?(?: (\d{4}))?/);
  if (!first) return { runEnd };
  const sm = first[2] ? MONTHS.indexOf(first[2].toLowerCase()) + 1 : em;
  const sy = first[3] ? Number(first[3]) : sm > em ? ey - 1 : ey;
  return { runStart: iso(sy, sm, Number(first[1])), runEnd };
}

/** Performance dates have a weekday but no year: take the year in the run whose weekday matches. */
function perfDate(s: string, fromYear: number): string | undefined {
  const m = s.match(/(\w+) (\d{1,2}) (\w+)/);
  if (!m) return;
  const wd = DAYS.indexOf(m[1].toLowerCase()), mon = MONTHS.indexOf(m[3].toLowerCase());
  for (const y of [fromYear, fromYear + 1])
    if (mon >= 0 && new Date(Date.UTC(y, mon, Number(m[2]))).getUTCDay() === wd) return iso(y, mon + 1, Number(m[2]));
}

function time24(s: string): string | undefined {
  const m = s.match(/(\d{1,2})(?:[:.](\d{2}))?\s*([ap])\.?m/i);
  if (!m) return;
  const h = (Number(m[1]) % 12) + (m[3].toLowerCase() === "p" ? 12 : 0);
  return `${String(h).padStart(2, "0")}:${m[2] ?? "00"}`;
}

function splitName(name: string): { title: string; company?: string } {
  const m = name.match(/^(.+?)\s+[-–]\s+(.+)$/);
  if (!m) return { title: name };
  let [, company, title] = m;
  if (company === "Ebony Scrooge") [company, title] = [title, company];
  if (/presents$/i.test(company)) return { title };
  // "Company - Name – Show" style: the show is after the last dash.
  const last = name.match(/^(.+\/.+?)\s+–\s+(.+)$/);
  if (last) [, company, title] = last;
  return { title, company };
}

async function scrapeEvent(card: Card): Promise<Event | null> {
  const url = `${BASE}${card.slug}/`;
  const $ = cheerio.load(await get(url));
  const range = runRange(card.dates);
  const fromYear = Number((range.runStart ?? new Date().toISOString()).slice(0, 4));
  const today = new Date().toISOString().slice(0, 10);

  const performances: Performance[] = [];
  const prices: number[] = [];
  const tags = new Set<string>();
  $(".c-event-instance").each((_, el) => {
    const date = perfDate(squash($(el).find(".c-event-instance__date").text()), fromYear);
    const time = time24($(el).find(".c-event-instance__time").text());
    if (!date || !time || date < today) return;
    const price = $(el).find(".c-event-instance__price").text().match(/£\s*(\d+(?:\.\d+)?)/);
    if (price) prices.push(Number(price[1]));
    const label = $(el).find(".c-availability-indicator__label").text();
    const soldOut = /sold out/i.test($(el).find(".c-event-instance__actions").text());
    const noteText = squash($(el).find(".c-event-instance__note, .c-event-instance__access-term summary").map((_, n) => $(n).text()).get().join(" "));
    const notes: string[] = [];
    for (const [re, note, tag] of [
      [/relaxed/i, "Relaxed performance", "relaxed"], [/caption/i, "Captioned", "captioned"],
      [/audio[- ]descri/i, "Audio described", "audio-described"], [/BSL|sign language/i, "BSL interpreted", ""],
      [/post-show talk/i, "Post-show talk", ""],
    ] as const) if (re.test(noteText)) { notes.push(note); if (tag) tags.add(tag); }
    performances.push({
      start: londonIso(date, time),
      status: soldOut ? "soldout" : /limited/i.test(label) ? "limited" : /good|fair/i.test(label) ? "available" : "unknown",
      note: notes.join(", ") || undefined,
    });
  });

  const info = $(".c-event-content__important-info").first();
  const strap = squash(info.find("p.lead-p").first().text());
  const blurb = info.find("p").not(".lead-p, .smaller-p").map((_, p) => squash($(p).text())).get()
    .filter((t) => t.length > 60 && !/^header image/i.test(t)).slice(0, 2).join(" ")
    // A few simple pages have no "important info" block.
    || $(".c-event-content p, section.c-page p").map((_, p) => squash($(p).text())).get()
      .filter((t) => t.length > 60 && !/^header image|cookie/i.test(t)).slice(0, 2).join(" ");

  const fromPrice = $(".c-event-details__prices").first().text().match(/£\s*(\d+(?:\.\d+)?)/);
  if (fromPrice) prices.push(Number(fromPrice[1]));

  const { title, company } = splitName(card.name);
  const genre: Genre = THEATRE.test(card.slug) ? "theatre" : BALLET.test(card.name) ? "ballet" : "dance";
  if (/whole family|family show|for all ages|all the family|young children|children aged|for families/i.test(`${strap} ${blurb}`)) tags.add("family");
  if (/world premiere/i.test(`${strap} ${blurb}`)) tags.add("premiere");

  return finalise({
    id: makeId("sadlers-wells", card.slug),
    venueId: "sadlers-wells",
    title,
    subtitle: company ?? (strap || undefined),
    genre,
    space: card.space || (card.slug.startsWith("ballet-shoes") ? undefined : "Sadler's Wells Theatre"),
    company,
    people: [],
    description: cleanText(blurb || strap, 500),
    image: card.image,
    url,
    performances,
    runStart: performances.length ? undefined : range.runStart,
    runEnd: performances.length ? undefined : range.runEnd,
    priceMin: prices.length ? Math.min(...prices) : undefined,
    tags: [...tags],
  });
}

const scraper: Scraper = {
  venueId: "sadlers-wells",
  async scrape() {
    const cards = (await listCards()).filter((c) => !EXCLUDE.test(c.slug));
    if (!cards.length) throw new Error("no event cards on sadlerswells.com/whats-on");
    const limit = pLimit(3);
    const events = await Promise.all(cards.map((c) => limit(async () => {
      try { return await scrapeEvent(c); }
      catch (e) { console.warn(`sadlers-wells: skipped ${c.slug}: ${e}`); return null; }
    })));
    return events.filter((e): e is Event => e !== null);
  },
};
export default scraper;
