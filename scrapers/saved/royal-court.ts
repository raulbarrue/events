// Reader for a saved Royal Court "What's on" page (inbox/royal-court*.html).
// Reads the "Season productions" block only. "Other Events" (writers' groups, tours, cinema,
// West End / New York / regional transfers) is skipped.
// The listing gives run dates and no room (Downstairs/Upstairs), so `space` is left empty.
import type { Event } from "../schema.js";
import type { SavedReader } from "../saved.js";
import { makeId, cleanText, parseUkDate, finalise } from "../lib/util.js";

const BASE = "https://royalcourttheatre.com";
const OUT_OF_SCOPE = /\b(talk|reading|workshop|tour|in conversation)s?\b|cinema|west end/i;

/** "Written by X. Directed by Y." → ["X", "Y"] */
function credits(line: string): string[] {
  const names = [...line.matchAll(/(?:^(?:written )?by|directed(?: by)?)\s+([^.,(]+)/gi)].map((m) => m[1].trim());
  return [...new Set(names)];
}

/** Drop press quotes and ticket-allocation notices, which are not a description of the show. */
function blurb(text: string): string {
  const t = cleanText(text, 500).replace(/^The advance £\d+ .*?sold out for this production\.\s*/i, "");
  return t.startsWith("★") ? "" : t;
}

const read: SavedReader = (_html, $) => {
  const today = new Date().toISOString().slice(0, 10);
  const out: Event[] = [];
  // The block can be split into several grids; it ends at the "Other Events" panel.
  const season = $("h2").filter((_, h) => /^\s*Season productions\s*$/i.test($(h).text())).nextUntil("h2, .o-panel");
  season.find(".c-media--event").each((_, el) => {
    const card = $(el);
    const title = cleanText(card.find(".c-media__title").first().text(), 200);
    const href = card.attr("@click")?.match(/'(https?:[^']+|\/[^']+)'/)?.[1];
    if (!title || !href || OUT_OF_SCOPE.test(title)) return;
    const url = new URL(href, BASE).href;

    const date = (prop: string) => {
      const t = card.find(`time[itemprop="${prop}"]`);
      return t.attr("datetime")?.slice(0, 10) ?? parseUkDate(t.text());
    };
    const until = /^\s*(Now playing )?until\b/i.test(card.find(".c-media__datetime").first().text());
    let start = until ? today : date("startDate");
    const end = date("endDate") ?? start;
    if (!start || !end) return;
    if (start < today) start = today;

    const subtitle = cleanText(card.find(".c-media__posttitle").first().text(), 200);
    const srcset = card.find("img").attr("srcset") ?? "";
    const image = srcset.match(/(\S+)\s+700w/)?.[1] ?? card.find("img").attr("src");
    const slug = new URL(url).pathname.split("/").filter(Boolean).at(-1)!;
    const e = finalise({
      id: makeId("royal-court", slug), venueId: "royal-court", title, genre: "theatre",
      subtitle: subtitle || undefined, people: credits(subtitle),
      description: blurb(card.find(".c-media__summary").text()),
      image: image ? new URL(image, BASE).href : undefined,
      url, performances: [], tags: [], runStart: start, runEnd: end,
    });
    if (e) out.push(e);
  });
  return out;
};
export default read;
