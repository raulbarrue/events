// Barbican: category listing pages -> event page -> /whats-on/event/{nid}/performances (all plain GETs).
// Note on times: listing <time datetime="...Z"> is true UTC, but the performances page labels London
// wall-clock time with "Z", so there we take the date from the attribute and the time as written.
import * as cheerio from "cheerio";
import pLimit from "p-limit";
import type { Scraper, Event, Genre, Performance } from "../schema.js";
import { get, getDom } from "../lib/http.js";
import { makeId, cleanText, londonIso, toLondonIso, finalise } from "../lib/util.js";

const BASE = "https://www.barbican.org.uk";
const CATEGORIES = ["classical-music", "theatre-dance"];

interface Item { path: string; title: string; nid?: string; tags: string[]; times: string[] }

async function listing(category: string): Promise<Item[]> {
  const items: Item[] = [];
  for (let page = 0; page < 30; page++) {
    const $ = await getDom(`${BASE}/whats-on/${category}?page=${page}`);
    const cards = $(".search-listing--event");
    if (!cards.length) break;
    cards.each((_, el) => {
      const c = $(el);
      const path = c.find("a.search-listing__link").attr("href");
      if (!path?.includes("/event/")) return;
      items.push({
        path,
        title: c.find(".listing-title--event").first().text().replace(/\s+/g, " ").trim(),
        nid: c.find("[data-saved-event-id]").first().attr("data-saved-event-id"),
        tags: c.find(".tag__plain").map((_, t) => $(t).text().trim()).get(),
        times: c.find(".listing-date time").map((_, t) => $(t).attr("datetime")!).get(),
      });
    });
  }
  return items;
}

/** Listing titles are cut off; prefer the event page's og:title (minus " | Barbican"). */
function fullTitle($: any, fallback: string): string {
  const og = cleanText(($('meta[property="og:title"]').attr("content") ?? "").replace(/\s*\|\s*Barbican\s*$/i, ""), 200);
  return og && og.length >= fallback.length ? og : fallback;
}

/** Out of scope by title: talks, workshops, jazz/swing, DJ, world-music series. */
const BAD_TITLE = /\btalk\b|masterclass|podcast|workshop|composers[’'] scheme|discovery showcase|study day|free jazz|glenn miller|frontline battle|\bDJ\b|^darbar\b|\btour\b/i;
/** Events also tagged "Contemporary music" are dropped unless clearly classical or stage work. */
const CLASSICAL_CROSSOVER = /quartet|quatuor|voces8|fazıl say/i;

function inScope(i: Item) {
  if (BAD_TITLE.test(i.title)) return false;
  if (i.tags.includes("Contemporary music") && !i.tags.includes("Theatre & dance") && !CLASSICAL_CROSSOVER.test(i.title)) return false;
  return true;
}

function genreOf(i: Item, lead: string, body: string): Genre {
  const stage = i.tags.includes("Theatre & dance");
  const head = `${i.title} ${lead}`.toLowerCase();
  if (/\bopera\b|\bopera scenes\b|chamber opera/.test(head)) return "opera";
  if (/\bopera\b/.test(body.slice(0, 500).toLowerCase()) && (stage || /concert performance|in concert/i.test(body))) return "opera";
  if (stage && i.tags.includes("Classical music") && /\bopera\b/i.test(body)) return "opera";
  if (!stage) return "classical";
  if (/\bballet\b/.test(head)) return i.tags.includes("Classical music") ? "classical" : "ballet";
  const danceWords = /\b(dance|dancers|choreographer|choreographic|choreography|hip[- ]hop)\b|boy blue/;
  const danceWork = /contemporary dance|dance (work|piece|theatre|performance)|choreograph(er|ic)\b/;
  if (!/musical/.test(head) && (danceWords.test(head) || danceWork.test(body.slice(0, 600).toLowerCase()))) return "dance";
  return i.tags.includes("Classical music") ? "classical" : "theatre";
}

async function performances(nid: string): Promise<Performance[]> {
  const $ = cheerio.load(await get(`${BASE}/whats-on/event/${nid}/performances`));
  const out: Performance[] = [];
  $(".instance-listing").each((_, el) => {
    const c = $(el);
    const t = c.find(".instance-time time").first();
    const date = t.attr("datetime")?.slice(0, 10);
    const m = t.text().trim().match(/^(\d{1,2})(?:[.:](\d{2}))?\s*(am|pm)$/i);
    if (!date) return;
    let time = t.attr("datetime")!.slice(11, 16);
    if (m) time = `${String((Number(m[1]) % 12) + (m[3].toLowerCase() === "pm" ? 12 : 0)).padStart(2, "0")}:${m[2] ?? "00"}`;
    const button = c.find(".instance-listing__button").text();
    const status = /sold ?out/i.test(button) ? "soldout" : /choose seats|book/i.test(button) ? "available" : "unknown";
    out.push({ start: londonIso(date, time), status });
  });
  return out;
}

async function detail(i: Item): Promise<Event | null> {
  const $ = await getDom(BASE + i.path);
  const space = $(".event-byline__venue").first().text().replace(/\s+/g, " ").trim() || undefined;
  if (space && /st\.? luke/i.test(space)) return null; // covered by lso-st-lukes

  const lead = cleanText($(".lead-text").first().text(), 500);
  if (/^an introduction to\b/i.test(lead)) return null; // pre-concert talk
  const bodyEl = $(".layout-main-with-sidebar__main .wysiwyg-content").first();
  bodyEl.find(".tag-buttons, .footnote").remove();
  const body = cleanText(bodyEl.find("p").map((_, p) => $(p).html()).get().join(" ") || bodyEl.html(), 2000);
  const sentences = `${lead} ${body}`.trim().split(/(?<=[.!?]["’”)]?)(?<!\b(?:No|Op|St|Mr|Dr)\.)\s+/);
  const description = cleanText(sentences.slice(0, lead.length > 150 ? 2 : 3).join(" "), 500);

  const composers: string[] = [], performers: { name: string; role: string }[] = [], creatives: string[] = [];
  $(".related-people").each((_, el) => {
    const heading = $(el).find(".related-people__title").text().trim().toLowerCase();
    $(el).find("li").each((_, li) => {
      const name = $(li).find(".label-value-list__label").text().replace(/\s+/g, " ").trim();
      const role = $(li).find(".label-value-list__value").text().replace(/\s+/g, " ").trim();
      if (!name || name.length > 60 || /^(interval|various|trad)/i.test(name)) return;
      if (heading.includes("programme")) composers.push(name);
      else if (heading.includes("perform") || heading.includes("cast")) performers.push({ name, role });
      else if (/music|director|choreograph|writer|playwright|author|book|lyrics|composer|conductor/i.test(role) && !/casting|assistant|associate|supervisor|producer|additional/i.test(role)) creatives.push(name);
    });
  });
  const ensemble = /orchestra|sinfonia|philharmoni|ensemble|quartet|quatuor|singers|choir|consort|gewandhaus|talens|pomo|bbc so\b/i;
  const company = performers.find((p) => ensemble.test(p.name))?.name;
  const comp = [...new Set(composers)];
  const people = [...new Set([...comp.slice(0, 4), ...creatives, ...performers.filter((p) => p.name !== company).map((p) => p.name)])].slice(0, 8);
  const subtitle = comp.length ? comp.slice(0, 4).join(", ") : company;

  // Prices: "From £34 (£30 + £4 transaction fee)" -> ignore the bracketed breakdown.
  const price = $(".ticket-prices .accordion-item--unexpandable .accordion-item__value").map((_, e) => $(e).text()).get().join(" ").replace(/\([^)]*\)/g, "");
  const nums = [...price.matchAll(/£\s*(\d+(?:\.\d\d)?)/g)].map((m) => Number(m[1]));
  const free = !nums.length && (/\bfree\b/i.test(price) || /^free\b/i.test(i.title));

  const notes = $(".layout-main-with-sidebar__main .footnote").text();
  const rt = notes.match(/running time:?\s*(?:approximately|approx\.?|c\.)?\s*(?:(\d)\s*h(?:ours?|rs?)?)?\s*(?:(\d{1,3})\s*m)?/i);
  const duration = rt ? Number(rt[1] ?? 0) * 60 + Number(rt[2] ?? 0) : 0;

  let perfs = i.nid ? await performances(i.nid) : [];
  // Fallback: a single-date listing gives the exact (UTC) start time.
  if (!perfs.length && i.times.length === 1) perfs = [{ start: toLondonIso(i.times[0]), status: "unknown" }];

  const tags: string[] = [];
  if (free) tags.push("free");
  if (/family (concert|show)/i.test(i.title)) tags.push("family");
  if (/relaxed (concert|performance)/i.test(i.title)) tags.push("relaxed");
  // Ignore historical mentions ("world premiere in 1893").
  if (sentences.some((x) => /\b(world|uk|london|european) premiere\b/i.test(x) && !/\b1[6-9]\d\d\b|\b20[01]\d\b/.test(x))) tags.push("premiere");

  const image = $('meta[property="og:image"]').attr("content");
  return finalise({
    id: makeId("barbican", i.path.split("/").pop()!),
    venueId: "barbican",
    title: fullTitle($, i.title),
    subtitle,
    genre: genreOf(i, lead, body),
    space,
    company,
    people,
    description,
    image: image ? new URL(image, BASE).href : undefined,
    url: BASE + i.path,
    performances: perfs,
    runStart: perfs.length ? undefined : i.times[0] && toLondonIso(i.times[0]).slice(0, 10),
    runEnd: perfs.length ? undefined : i.times.at(-1) && toLondonIso(i.times.at(-1)!).slice(0, 10),
    priceMin: nums.length ? Math.min(...nums) : free ? 0 : undefined,
    priceMax: nums.length > 1 ? Math.max(...nums) : free ? 0 : undefined,
    durationMins: duration || undefined,
    tags,
  });
}

const scraper: Scraper = {
  venueId: "barbican",
  async scrape() {
    const lists = await Promise.all(CATEGORIES.map(listing));
    const items = [...new Map(lists.flat().map((i) => [i.path, i])).values()].filter(inScope);
    if (!items.length) throw new Error("barbican: no events found on listing pages");
    const limit = pLimit(4);
    let failed = 0;
    const events = await Promise.all(items.map((i) => limit(() => detail(i).catch((e) => {
      failed++;
      console.warn(`barbican: ${i.path}: ${e.message}`);
      return null;
    }))));
    if (failed > items.length / 4) throw new Error(`barbican: ${failed}/${items.length} detail fetches failed`);
    return events.filter((e): e is Event => e !== null);
  },
};
export default scraper;
