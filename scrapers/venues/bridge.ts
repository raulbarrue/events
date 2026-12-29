// Source: JSON-LD. /en-GB/whats-on links each production; its page carries a TheaterEvent with the run dates.
// Individual performance times are only on booking.bridgetheatre.co.uk, so performances[] is left empty.
import type { Scraper, Event } from "../schema.js";
import { getDom, jsonLd } from "../lib/http.js";
import { makeId, cleanText, toLondonIso, finalise } from "../lib/util.js";

const BASE = "https://www.bridgetheatre.co.uk";
const EXCLUDED = /comedy|talk|concert|gig|workshop|tour|voucher|gift/i;

const scraper: Scraper = {
  venueId: "bridge",
  async scrape() {
    const $list = await getDom(`${BASE}/en-GB/whats-on`);
    const paths = new Set<string>();
    $list('a[href*="/en-GB/event/"]').each((_, a) => {
      const path = new URL($list(a).attr("href")!, BASE).pathname;
      // /en-GB/event/<category>/<slug>
      if (!EXCLUDED.test(path.split("/")[3] ?? "")) paths.add(path);
    });
    if (!paths.size) throw new Error("bridge: no productions found on /en-GB/whats-on");

    const events: Event[] = [];
    for (const path of paths) {
      const url = BASE + path;
      const $ = await getDom(url);
      const ld = jsonLd($).find((x) => x["@type"] === "TheaterEvent");
      if (!ld?.startDate) {
        console.warn(`bridge: no TheaterEvent data at ${url}`);
        continue;
      }
      const runtime = $("main").text().match(/Runtime\s*(\d)\s*hrs?\s*(?:(\d{1,2})\s*min)?/i);
      const e = finalise({
        id: makeId("bridge", path.split("/").at(-1)!.replace(/-tickets$/, "")),
        venueId: "bridge",
        title: cleanText(ld.name),
        genre: "theatre",
        people: [ld.performer ?? []].flat().map((p: any) => p.name).filter(Boolean).slice(0, 8),
        description: cleanText(ld.description, 500),
        image: [ld.image].flat()[0],
        url,
        performances: [],
        runStart: toLondonIso(ld.startDate).slice(0, 10),
        runEnd: toLondonIso(ld.endDate ?? ld.startDate).slice(0, 10),
        ...(runtime ? { durationMins: Number(runtime[1]) * 60 + Number(runtime[2] ?? 0) } : {}),
        tags: [],
      });
      if (e) events.push(e);
    }
    return events;
  },
};
export default scraper;
