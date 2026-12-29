import type { Scraper, Event, Performance, Genre } from "../schema.js";
import { get } from "../lib/http.js";
import { makeId, cleanText, toLondonIso, finalise } from "../lib/util.js";
import pLimit from "p-limit";

// Source: the React Query state embedded in rbo.org.uk pages (listing + one page per production).
const BASE = "https://www.rbo.org.uk";
const LIST = `${BASE}/tickets-and-events`;

/** Tag ids for tours, talks, rehearsals and workshops. ("923" cinema broadcasts is NOT here: stage
 * productions that are also relayed to cinemas carry it. Cinema-only entries are dropped by location.) */
const EXCLUDE_TAGS = ["927", "924", "925", "926"];
const OPERA_MUSIC = "921", BALLET_DANCE = "922", AUDIO_DESCRIBED = "1063", CAPTIONED = "1138";
const SPACES: Record<string, string> = { "2": "Main Stage", "73": "Linbury Theatre", "5": "Crush Room" };
const CINEMA = "923", THURROCK = "31";
const EXCLUDE_TITLE = /insights|\btours?\b|in cinemas|rehearsal|class on stage|masterclass|workshop|family sundays|tea dance|coffee|live at lunch|sip and sketch/i;

function state(html: string): any[] {
  const at = html.indexOf("window.__REACT_QUERY_DEHYDRATED_STATE__");
  if (at < 0) throw new Error("rbo.org.uk: embedded state not found");
  let json = html.slice(html.indexOf("=", at) + 1, html.indexOf("</script>", at)).trim().replace(/;$/, "");
  let v = JSON.parse(json);
  if (typeof v === "string") v = JSON.parse(v);
  return v.queries;
}

function genreOf(c: any, text: string): Genre {
  if (/recitals? at lunch|dark nights|vocal artists/i.test(text)) return "classical";
  if (/next-generation-festival/.test(c.slug)) return "ballet";
  if (c.tags.includes(BALLET_DANCE)) return /contemporary dance|new dance creation|hip[- ]hop|zoonation/i.test(text) || /zoonation/.test(c.slug) ? "dance" : "ballet";
  if (/\bin concert\b/i.test(c.title)) return "classical";
  return "opera";
}

async function detail(url: string) {
  const html = await get(url);
  const queries = state(html);
  const page = queries.find((q) => q.queryKey[0] === "singleProductionPage")?.state.data.data;
  const availability = queries.find((q) => q.queryKey[0] === "activity-availability")?.state.data;
  return { page, prices: priceRange(html, availability?.included ?? []) };
}

/** Prefer the price range printed on the page; otherwise derive it from per-performance availability. */
function priceRange(html: string, included: any[]): number[] {
  const shown = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/&pound;/g, "£")
    .match(/Ticket price\s+£(\d+(?:\.\d+)?)(?:\s*-\s*£(\d+(?:\.\d+)?))?/);
  if (shown) return [shown[1], shown[2] ?? shown[1]].map(Number);
  const ranges = included.filter((a) => a.type === "activityAvailability")
    .map((a) => [a.attributes.minPriceAvailable, a.attributes.maxPriceAvailable])
    .filter(([lo, hi]) => lo > 0 && hi > 0);
  const top = Math.max(0, ...ranges.map(([, hi]) => hi));
  // Special sessions (schools, young-audience) are priced far below the public run; ignore them.
  return ranges.filter(([, hi]) => hi >= top / 2).flat();
}

async function toEvent(c: any): Promise<Event | null> {
  const today = new Date().toISOString().slice(0, 10);
  const title = cleanText(c.title);
  const blurb = cleanText(c.description, 500);
  const path: string | undefined = c.productionPageUrl ?? c.ctaBehaviour?.primaryCtaLink;
  if (!path?.startsWith("/production/")) return null;
  const url = BASE + path;

  const performances: Performance[] = c.performances
    .filter((p: any) => !/schools|tour/i.test(p.performanceType ?? "") && toLondonIso(p.date).slice(0, 10) >= today)
    .map((p: any) => ({
      start: toLondonIso(p.date),
      status: "unknown",
      note: /relaxed/i.test(p.performanceType) ? "Relaxed performance" : /matinee/i.test(p.performanceType) ? "Matinee" : undefined,
    }));

  let info: Awaited<ReturnType<typeof detail>> | undefined;
  try { info = await detail(url); }
  catch (e) { console.warn(`roh: no detail for ${c.slug}: ${e}`); }
  const production = info?.page?.production;
  const stage = info?.page?.stage;

  const creatives: { role: string; name: string }[] = [...(production?.creatives ?? []), ...(production?.mixedProgrammeCreatives ?? [])]
    .filter((x: any) => x?.name && x?.role);
  const key = creatives.filter((x) => /^(music|composer|choreograph|director|conductor|libretto)/i.test(x.role));
  const names = [...new Set(key.map((x) => cleanText(x.name)))].slice(0, 8);

  const genre = genreOf(c, `${title} ${blurb}`);
  const space = c.locations.map((l: string) => SPACES[l]).find(Boolean) ?? (/linbury/i.test(blurb) ? "Linbury Theatre" : undefined);
  // Resident companies only where it is unambiguous: main-stage productions, excluding school/young-artist showcases.
  const company = space === "Main Stage" && !/school|jette parker|jpa|festival/i.test(title)
    ? genre === "ballet" ? "The Royal Ballet" : genre === "opera" ? "The Royal Opera" : undefined
    : undefined;
  const lead = key.find((x) => (genre === "ballet" || genre === "dance" ? /^choreograph/i : /^(music|composer)/i).test(x.role));

  const tags: string[] = [];
  const all = `${blurb} ${cleanText(stage?.shortDescription)}`;
  if (c.tags.includes(AUDIO_DESCRIBED)) tags.push("audio-described");
  if (c.tags.includes(CAPTIONED)) tags.push("captioned");
  if (/world premiere/i.test(all)) tags.push("premiere");
  if (/new (production|staging)/i.test(all)) tags.push("new-production");
  if (/family|for all ages|mad hatter/i.test(`${title} ${all}`) && /zoonation|family/i.test(`${c.slug} ${all}`)) tags.push("family");

  const running = String(stage?.runningTimeSummary ?? "").match(/(\d+)\s*hours?(?:\s*(?:and)?\s*(\d+)\s*min)?|(\d+)\s*min/i);
  const duration = running ? (running[3] ? Number(running[3]) : Number(running[1]) * 60 + Number(running[2] ?? 0)) : undefined;

  // Festivals are announced with a window only.
  const window = !performances.length && c.startTime && c.endTime
    ? { runStart: toLondonIso(c.startTime).slice(0, 10), runEnd: toLondonIso(c.endTime).slice(0, 10), datesApproximate: true }
    : {};

  // Every dated performance is past or a schools show: nothing to list.
  if (c.performances.length && !performances.length) return null;

  return finalise({
    id: makeId("roh", c.slug),
    venueId: "roh",
    title,
    subtitle: lead ? cleanText(lead.name) : company,
    genre,
    space,
    company,
    people: names,
    description: cleanText(stage?.shortDescription || c.description, 500) || cleanText(production?.evergreenShortDescription, 500),
    image: c.imageResult?.desktopPath ?? c.imageTray?.desktopPath ?? undefined,
    url,
    performances,
    ...window,
    priceMin: info?.prices.length ? Math.min(...info.prices) : undefined,
    priceMax: info?.prices.length ? Math.max(...info.prices) : undefined,
    durationMins: duration || undefined,
    tags,
  });
}

const scraper: Scraper = {
  venueId: "roh",
  async scrape() {
    const listing = state(await get(LIST)).find((q) => q.queryKey[0] === "eventsPage")?.state.data.events;
    if (!listing?.events?.length) throw new Error("rbo.org.uk: empty listing");
    const today = new Date().toISOString().slice(0, 10);
    const wanted = listing.events.filter((c: any) => {
      const title = cleanText(c.title);
      if (c.isCancelled || c.isHiddenFromTicketsAndEvents || EXCLUDE_TITLE.test(title)) return false;
      if (c.tags.some((t: string) => EXCLUDE_TAGS.includes(t))) return false;
      if (c.locations.includes(CINEMA) || c.locations.includes(THURROCK)) return false;
      // Undated entries are works inside mixed bills, or old pages; keep only announced future windows.
      if (!c.performances.length) return !!c.startTime && !!c.endTime && c.endTime.slice(0, 10) >= today;
      return c.performances.some((p: any) => p.date.slice(0, 10) >= today) && c.tags.some((t: string) => t === OPERA_MUSIC || t === BALLET_DANCE);
    });
    const limit = pLimit(3);
    const events = await Promise.all(wanted.map((c: any) => limit(() => toEvent(c))));
    return events.filter((e): e is Event => e !== null);
  },
};
export default scraper;
