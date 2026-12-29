import pLimit from "p-limit";
import type { Scraper, Event } from "../schema.js";
import { get } from "../lib/http.js";
import { makeId, cleanText, toLondonIso, parsePrice, finalise } from "../lib/util.js";

/**
 * PARTIAL COVERAGE: only the events server-rendered on /whats-on (first page, ~12).
 * The site's CDN refused the paginated listing (403), so we deliberately do not fetch further pages.
 */
const BASE = "https://www.wigmore-hall.org.uk";

/** Every page embeds its data as JSON in <script id="props">. */
async function pageProps(path: string): Promise<any> {
  const html = await get(BASE + path, { retries: 0 });
  const json = html.match(/<script id="props" type="application\/json">([\s\S]*?)<\/script>/)?.[1];
  if (!json) throw new Error(`wigmore-hall: no props on ${path}`);
  // The blob contains non-JSON escapes such as "<\!--".
  return JSON.parse(json.replace(/\\\\|\\(?!["/bfnrtu])/g, (m) => (m === "\\\\" ? m : ""))).data.page;
}

const OUT_OF_SCOPE = /\b(jazz|global|folk|learning|families|family|schools|talks?|study|workshop|masterclass|dementia|neurodivergent)\b/i;
const titles = (conn: any): string[] => (conn?.edges ?? []).map((e: any) => e.node.title);

async function scrapeEvent(item: any): Promise<Event | null> {
  const p = await pageProps(item.url);
  if (OUT_OF_SCOPE.test([p.title, ...titles(p.genres), ...titles(p.series)].join(" | "))) return null;

  const title = cleanText(p.title, 200);
  const composers: string[] = (p.repertoire ?? []).flatMap((r: any) => (r.composers ?? []).map((c: any) => c.title));
  const artists: string[] = (p.credits ?? []).map((c: any) => c.artist?.title).filter(Boolean);
  const mins = String(p.duration ?? "").match(/(\d+)\s*min/i);

  return finalise({
    id: makeId("wigmore-hall", item.url.split("/").pop()!),
    venueId: "wigmore-hall",
    title,
    subtitle: cleanText(p.subtitleText, 200) || undefined,
    genre: "classical",
    people: [...new Set([...artists.slice(0, 5), ...composers])].slice(0, 8),
    description: cleanText(p.overviewText, 500),
    image: item.listingImage?.src,
    url: BASE + item.url,
    performances: [{ start: toLondonIso(p.date), status: "unknown" }],
    durationMins: mins ? Number(mins[1]) : undefined,
    ...parsePrice(p.pricesText),
    tags: [],
  });
}

const scraper: Scraper = {
  venueId: "wigmore-hall",
  async scrape() {
    const listing = await pageProps("/whats-on");
    const items: any[] = listing.items.edges.map((e: any) => e.node);
    const limit = pLimit(2);
    const events = await Promise.all(items.map((i) => limit(() => scrapeEvent(i).catch((e) => (console.warn(String(e)), null)))));
    return events.filter((e): e is Event => !!e);
  },
};
export default scraper;
