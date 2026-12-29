// Reader for a saved Donmar Warehouse "What's on" page (inbox/donmar*.html).
// Keeps the production cards only; West End transfers are separate link blocks and are not read.
// The listing gives run dates, not performance times or prices.
import type { Event } from "../schema.js";
import type { SavedReader } from "../saved.js";
import { makeId, cleanText, parseUkDate, finalise } from "../lib/util.js";

const BASE = "https://www.donmarwarehouse.com";
const OUT_OF_SCOPE = /\b(talk|reading|workshop|tour|in conversation|participation|take part)s?\b|west end|broadway/i;

const read: SavedReader = (_html, $) => {
  const today = new Date().toISOString().slice(0, 10);
  const out: Event[] = [];
  $(".c-media--event").each((_, el) => {
    const card = $(el);
    const title = cleanText(card.find(".c-media__title").first().text(), 200);
    const href = card.find(".c-media__actions a.o-button--outline").attr("href")
      ?? card.attr("@click")?.match(/'([^']+)'/)?.[1];
    if (!title || !href || OUT_OF_SCOPE.test(title)) return;
    const url = new URL(href.split("#")[0], BASE).href;
    if (!new URL(url).pathname.startsWith("/events/")) return;

    const date = (prop: string) => {
      const t = card.find(`time[itemprop="${prop}"]`);
      return t.attr("datetime")?.slice(0, 10) ?? parseUkDate(t.text());
    };
    // "Until Sat 6 Feb 2027": already running, so it starts today.
    const until = /^\s*(Now playing )?until\b/i.test(card.find(".c-media__datetime").first().text());
    let start = until ? today : date("startDate");
    const end = date("endDate") ?? start;
    if (!start || !end) return;
    if (start < today) start = today;

    const subtitle = cleanText(card.find(".c-media__posttitle").first().text(), 200);
    const writer = subtitle.match(/^by ([^.,(]+)/i)?.[1].trim();
    const image = card.find(".c-media__image-l img").attr("src") ?? card.find("img").attr("src");
    const slug = new URL(url).pathname.split("/").filter(Boolean).at(-1)!;
    const e = finalise({
      id: makeId("donmar", slug), venueId: "donmar", title, genre: "theatre",
      subtitle: subtitle || undefined, people: writer ? [writer] : [],
      description: cleanText(card.find(".c-media__summary").html(), 500),
      image: image ? new URL(image, BASE).href : undefined,
      url, performances: [], tags: [], runStart: start, runEnd: end,
    });
    if (e) out.push(e);
  });
  return out;
};
export default read;
