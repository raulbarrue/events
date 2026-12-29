// Southbank Centre blocks automated requests, so its classical programme is read from the resident
// orchestras' own sites (LPO, Philharmonia, OAE), keeping only Royal Festival Hall, Queen Elizabeth
// Hall and Purcell Room dates. Plain GETs only.
import type { CheerioAPI } from "cheerio";
import * as cheerio from "cheerio";
import pLimit from "p-limit";
import type { Scraper, Event, Performance, Genre } from "../schema.js";
import { getDom, getJson, jsonLd } from "../lib/http.js";
import { makeId, cleanText, londonIso, parseUkDate, finalise } from "../lib/util.js";

const LPO = "https://lpo.org.uk";
const PHIL = "https://philharmonia.co.uk";
const OAE = "https://oae.co.uk";

/** Talks, rehearsals, family/schools sessions, film and pops shows, judged on the title. */
const BAD_TITLE = /rehearsal|\btalk\b|workshop|\bfamily\b|families|schools?\b|\btots\b|funharmonics|brightsparks|key stage|at the movies|\bfilms?\b|debates?\b|insight|lecture|\bpops?\b|orchestra unwrapped|crisis creates/i;
const OPERA = /opera rara|opera in concert|concert performance|semi-?staged|fully[- ]staged opera/i;
const ENSEMBLE = /orchestra|sinfonia|ensemble|quartet|choir|chorus|singers|voices|consort|players|musicians|artists|members of|students|cellos|\bLPO\b/i;

/** The three halls only; foyers and function rooms do not count. */
function hall(text: string): string | undefined {
  if (/foyer|function room/i.test(text)) return;
  if (/royal festival hall/i.test(text)) return "Royal Festival Hall";
  if (/queen elizabeth hall/i.test(text)) return "Queen Elizabeth Hall";
  if (/purcell room/i.test(text)) return "Purcell Room";
}

const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const uniq = (a: string[]) => [...new Set(a.map(squash).filter(Boolean))];
const genreOf = (text: string): Genre => (OPERA.test(text) ? "opera" : "classical");

/** Conductor and soloists first, leaving room for composers (max 8). */
function people(performers: string[], composers: string[]): string[] {
  const p = uniq(performers).filter((n) => !ENSEMBLE.test(n)), c = uniq(composers).filter((n) => !/\bworks\b/i.test(n));
  const head = p.slice(0, Math.max(8 - c.length, 5));
  return uniq([...head, ...c]).slice(0, 8);
}

/** "7.30pm" -> "19:30" */
function to24(h: string, m: string | undefined, ap: string) {
  return `${String((Number(h) % 12) + (ap.toLowerCase() === "pm" ? 12 : 0)).padStart(2, "0")}:${m ?? "00"}`;
}

/** Fetch detail pages politely; give up on the orchestra if many of them fail. */
async function each<T>(name: string, items: T[], url: (t: T) => string, fn: (t: T) => Promise<Event | null>): Promise<Event[]> {
  const limit = pLimit(4);
  let failed = 0;
  const out = await Promise.all(items.map((it) => limit(() => fn(it).catch((e) => {
    failed++;
    console.warn(`southbank (${name}): ${url(it)}: ${e.message}`);
    return null;
  }))));
  if (failed > items.length / 4) throw new Error(`${failed}/${items.length} detail fetches failed`);
  return out.filter((e): e is Event => e !== null);
}

// ---- London Philharmonic Orchestra: What's On cards (tagged by hall), then each page's JSON-LD ----
interface LpoCard { url: string; hall: string }

async function lpo(): Promise<Event[]> {
  const $ = await getDom(`${LPO}/whats-on/`);
  if (!$(".card-event").length) throw new Error("no cards on What's On page");
  const cards = new Map<string, LpoCard>();
  $(".card-event").each((_, el) => {
    const c = $(el);
    const h = hall((c.attr("data-location") ?? "").replace(/-foyer[-\d]*/g, " foyer").replace(/-/g, " "));
    const url = c.find('a[href*="/event/"]').first().attr("href")?.split("#")[0];
    if (!h || !url || /family|members-events/.test(c.attr("data-category") ?? "") || BAD_TITLE.test(url.replace(/-/g, " "))) return;
    cards.set(url, { url, hall: h });
  });
  return each("LPO", [...cards.values()], (c) => c.url, lpoDetail);
}

async function lpoDetail(card: LpoCard): Promise<Event | null> {
  const $ = await getDom(card.url);
  const title = squash($("h1").first().text());
  if (BAD_TITLE.test(title)) return null;

  // LPO's event JSON-LD has raw line breaks inside strings, which JSON.parse rejects.
  $('script[type="application/ld+json"]').each((_, s) => { $(s).text($(s).text().replace(/[\u0000-\u001f]+/g, " ")); });
  const performances: Performance[] = [];
  let space: string | undefined;
  for (const ld of jsonLd($).filter((x) => x["@type"] === "Event" && x.startDate)) {
    const loc = String(ld.location?.name ?? "");
    // Some pages give only "London" here; the listing card then names the hall.
    const h = hall(loc) ?? (/^london$/i.test(loc) ? card.hall : undefined);
    if (!h) continue;
    space ??= h;
    // The times are London wall-clock even though they are labelled +00:00 all year.
    const m = String(ld.startDate).match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
    if (m) performances.push({ start: londonIso(m[1], m[2]) });
  }
  if (!performances.length) {
    console.warn(`southbank (LPO): no dated Southbank performance at ${card.url}`);
    return null;
  }

  const list = (heading: RegExp) => $("p.medium").filter((_, p) => heading.test($(p).text())).first().next("ul");
  const composers = list(/the music/i).find(".composer, li > span:first-child").map((_, s) => $(s).text()).get();
  const performers = list(/the performers/i).children("li").map((_, li) => $(li).find("span").first().text()).get();
  const intro = $("p.intro").first();
  const blurb = [intro, ...intro.nextAll("p").toArray().map((p) => $(p))].map((p) => squash(p.text())).filter(Boolean).slice(0, 2).join(" ");
  const description = cleanText(blurb || $('meta[property="og:description"]').attr("content"), 500);
  // The main column (description, date, hall, price); the "Related events" block sits outside it.
  const body = squash($(".event-details").first().parent().text());
  const price = squash($(".event-details").first().text()).match(/Tickets[^£]{0,40}£\s*(\d+(?:\.\d\d)?)/i)?.[1];
  const free = !price && /free to attend|free performance|this free |free for ticket[- ]holders/i.test(body);

  return finalise({
    id: makeId("southbank", `lpo-${new URL(card.url).pathname.split("/").filter(Boolean).pop()}`),
    venueId: "southbank",
    title,
    subtitle: uniq(composers).slice(0, 4).join(", ") || undefined,
    genre: genreOf(`${title} ${body}`),
    space,
    company: "London Philharmonic Orchestra",
    people: people(performers, composers),
    description,
    image: $('meta[property="og:image"]').attr("content"),
    url: card.url,
    performances,
    priceMin: free ? 0 : price ? Number(price) : undefined,
    priceMax: free ? 0 : undefined,
    tags: free ? ["free"] : [],
  });
}

// ---- Philharmonia: paginated What's On, then each concert page ----
async function philharmonia(): Promise<Event[]> {
  const urls = new Set<string>();
  let pages = 1;
  for (let page = 1; page <= pages && page <= 15; page++) {
    const $ = await getDom(`${PHIL}/whats-on/${page > 1 ? `page/${page}/` : ""}`);
    $('a[href*="/whats-on/page/"]').each((_, a) => {
      pages = Math.max(pages, Number($(a).attr("href")!.match(/page\/(\d+)/)?.[1] ?? 1));
    });
    $(".c-event-card").each((_, el) => {
      const c = $(el);
      const url = c.find("a.c-event-card__img-link").attr("href");
      const type = squash(c.find(".c-col__label").first().text());
      const venues = squash(c.find(".c-event-card__venues").text());
      // Cards without a venue (free chamber concerts) are checked on their own page.
      if (!url || !/^(concert|small-ensemble)/i.test(type) || (venues && (!hall(venues) || /multiple/i.test(venues)))) return;
      if (!BAD_TITLE.test(squash(c.find(".c-event-card__title").text()))) urls.add(url);
    });
  }
  if (!urls.size) throw new Error("no concerts on What's On pages");
  return each("Philharmonia", [...urls], (u) => u, philDetail);
}

async function philDetail(url: string): Promise<Event | null> {
  const $ = await getDom(url);
  const title = squash($(".c-masthead__title").first().text());
  if (BAD_TITLE.test(title)) return null;
  // Venue from the masthead; if it has none, from the venue panel (the column headed with its address).
  const masthead = squash($(".c-masthead__venue").text());
  const panel = $(".c-col-title").filter((_, h) => /southbank centre/i.test($(h).next().text())).first().text();
  const space = hall(masthead || panel);
  if (!space) return null;

  const performances: Performance[] = [];
  for (const m of squash($(".c-masthead__datetime").text()).matchAll(/(\d{1,2} [A-Za-z]+ \d{4}),? (\d{1,2})(?:[.:](\d{2}))?\s*(am|pm)/gi)) {
    const date = parseUkDate(m[1]);
    if (date) performances.push({ start: londonIso(date, to24(m[2], m[3], m[4])) });
  }

  const artists = $(".c-artists-panel__content p").map((_, p) => ($(p).html() ?? "").split(/<br[^>]*>/i)).get()
    .map((l) => squash(cheerio.load(l, null, false).text()).split(/\s+[–—-]\s+/)[0]);
  const composers = $(".c-audio-panel__composer").map((_, s) => $(s).text()).get();
  const description = cleanText(
    $(".c-col-text-area > p").map((_, p) => squash($(p).text())).get().filter(Boolean).slice(0, 2).join(" ")
      || $('meta[property="og:description"]').attr("content"), 500);
  const priceText = squash($(".c-masthead__price").text());
  const free = /\bfree\b/i.test(priceText);
  const price = priceText.match(/£\s*(\d+(?:\.\d\d)?)/)?.[1];
  const running = squash($("h4, h5, h3").filter((_, h) => /^\s*running time/i.test($(h).text())).first().next().text());
  const hours = Number(running.match(/(\d+)\s*(?:hours?|hrs?)/i)?.[1] ?? 0), mins = Number(running.match(/(\d+)\s*min/i)?.[1] ?? 0);

  return finalise({
    id: makeId("southbank", `phil-${new URL(url).pathname.split("/").filter(Boolean).pop()}`),
    venueId: "southbank",
    title,
    subtitle: uniq(composers).slice(0, 4).join(", ") || undefined,
    genre: genreOf(`${title} ${description}`),
    space,
    company: "Philharmonia Orchestra",
    people: people(artists, composers),
    description,
    image: $(".c-masthead__img img").attr("src") ?? $('meta[property="og:image"]').attr("content"),
    url,
    performances,
    priceMin: free ? 0 : price ? Number(price) : undefined,
    priceMax: free ? 0 : undefined,
    durationMins: hours * 60 + mins || undefined,
    tags: free ? ["free"] : [],
  });
}

// ---- Orchestra of the Age of Enlightenment: WordPress REST list, then each event page ----
interface OaeItem { slug: string; link: string; excerpt: { rendered: string } }

async function oae(): Promise<Event[]> {
  const cats = await getJson<{ id: number; slug: string }[]>(`${OAE}/wp-json/wp/v2/categories?per_page=100&_fields=id,slug`);
  const ids = cats.filter((c) => /^southbank-centre|^london-concerts|^the-night-shift/.test(c.slug)).map((c) => c.id);
  if (!ids.length) throw new Error("no London/Southbank categories");
  const items: OaeItem[] = [];
  for (let page = 1; page <= 5; page++) {
    const batch = await getJson<OaeItem[]>(`${OAE}/wp-json/wp/v2/event?categories=${ids.join(",")}&per_page=100&page=${page}&_fields=slug,link,excerpt`);
    items.push(...batch);
    if (batch.length < 100) break;
  }
  if (!items.length) throw new Error("no events from REST API");
  // "-temp" slugs are unpublished-style duplicates of a real event page.
  return each("OAE", items.filter((i) => !/-temp\b|tots|schools/.test(i.slug)), (i) => i.link, oaeDetail);
}

/** Lines of a header block, with \x02 marking where bold (the name) ends. */
function lines($: CheerioAPI, heading: RegExp): string[] {
  const item = $(".event-header__list-title").filter((_, t) => heading.test(squash($(t).text()))).first().parent();
  return item.find("p").not(".event-header__list-title").map((_, p) =>
    ($(p).html() ?? "").replace(/\s+/g, " ").replace(/<br[^>]*>/gi, "\n").replace(/<\/strong>/gi, "\x02")).get()
    .flatMap((h: string) => cheerio.load(h, null, false).text().split("\n"))
    .map((l) => l.trim()).filter(Boolean);
}

/** "RIMSKY-KORSAKOV" -> "Rimsky-Korsakov" */
const titleCase = (s: string) => s === s.toUpperCase()
  ? s.toLowerCase().replace(/(^|[\s.\-'’])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/^(Js|Jc|Cpe)\b/, (x) => x.toUpperCase())
  : s;

async function oaeDetail(item: OaeItem): Promise<Event | null> {
  const $ = await getDom(item.link);
  const space = hall($(".event-header__location-title").first().text());
  const title = squash($("h1.event-header-title, .event-header h1").first().text()) || squash($("h1").last().text());
  if (!space || BAD_TITLE.test(title)) return null;

  const when = squash($(".event-header__date").first().text());
  // A page with no date set shows today's date at 00:00, so midnight means "no date".
  const date = /\b00:00\b/.test(when) ? undefined : parseUkDate(when);
  const performances: Performance[] = date
    ? [...when.matchAll(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/g)].map((m) => ({ start: londonIso(date, `${m[1].padStart(2, "0")}:${m[2]}`) }))
    : [];
  if (!date) {
    console.warn(`southbank (OAE): no date on page, skipped ${item.link}`);
    return null;
  }

  // Composers are the upper-case bold names in the "Music" block.
  const composers = lines($, /^music( includes)?$/i).filter((l) => l.includes("\x02") || l === l.toUpperCase())
    .map((l) => l.split("\x02")[0].trim()).filter((n) => n.length > 2 && n.length < 40 && n === n.toUpperCase()).map(titleCase);
  const performers = lines($, /artists|performers/i)
    .map((l) => l.split("\x02")[0].replace(/\s+[a-z][^A-Z]*$/, "").trim())
    .filter((n) => n.length > 3 && n.length < 50 && /\s/.test(n));
  const description = cleanText(item.excerpt?.rendered || $('meta[property="og:description"]').attr("content"), 500);
  const info = squash($(".event-header__details").first().text());
  // "£18 – £99", "£18 – 77 (Premium £90)" or "From £24".
  const priceText = info.match(/Price\s*((?:From\s*)?£[\d\s.–—-]*£?[\d.]*(?:\s*\([^)]*\))?)/i)?.[1] ?? "";
  const prices = [...priceText.matchAll(/\d+(?:\.\d\d)?/g)].map((m) => Number(m[0]));
  const dur = info.match(/Duration\s*(?:approximately\s*)?(?:(\d+)\s*hours?)?\s*(?:(\d+)\s*min)?/i);
  const duration = Number(dur?.[1] ?? 0) * 60 + Number(dur?.[2] ?? 0);

  return finalise({
    id: makeId("southbank", `oae-${item.slug}`),
    venueId: "southbank",
    title,
    subtitle: uniq(composers).slice(0, 4).join(", ") || undefined,
    genre: genreOf(`${title} ${description} ${$(".main-content").first().text()}`),
    space,
    company: "Orchestra of the Age of Enlightenment",
    people: people(performers, composers),
    description,
    image: $('meta[property="og:image"]').attr("content"),
    url: item.link,
    performances,
    runStart: performances.length ? undefined : date,
    runEnd: performances.length ? undefined : date,
    priceMin: prices.length ? Math.min(...prices) : undefined,
    priceMax: prices.length && !/^from/i.test(priceText) ? Math.max(...prices) : undefined,
    durationMins: duration || undefined,
    tags: [],
  });
}

const scraper: Scraper = {
  venueId: "southbank",
  async scrape() {
    const sources = { LPO: lpo, Philharmonia: philharmonia, OAE: oae };
    const names = Object.keys(sources);
    const results = await Promise.allSettled(Object.values(sources).map((f) => f()));
    const events: Event[] = [];
    results.forEach((r, i) => {
      if (r.status === "fulfilled") events.push(...r.value);
      else console.warn(`southbank: ${names[i]} failed: ${r.reason?.message ?? r.reason}`);
    });
    if (results.every((r) => r.status === "rejected")) throw new Error("southbank: all three orchestra sources failed");
    return events;
  },
};
export default scraper;
