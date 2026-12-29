// Reader for a saved National Theatre "What's on → In theatres" page (inbox/national-theatre*.html).
// Keeps only productions in the NT's own South Bank theatres; tours, West End transfers and cinema are skipped.
// The listing gives run dates, not performance times.
import type { Event } from "../schema.js";
import type { SavedReader } from "../saved.js";
import { makeId, cleanText, parsePrice, parseUkDate, finalise } from "../lib/util.js";

const OWN_THEATRES = /^(Olivier|Lyttelton|Dorfman)( Theatre)?$/i;

/** "Until 13 January 2027" | "30 January — 24 April 2027" | "14 February 2027" → run dates */
function runDates(text: string, today: string): { runStart: string; runEnd: string } | null {
  const t = text.replace(/\s+/g, " ").trim();
  const until = t.match(/^Until (.+)$/i);
  if (until) { const end = parseUkDate(until[1]); return end ? { runStart: today, runEnd: end } : null; }
  const [a, b] = t.split(/\s*[—–-]\s*/);
  const end = parseUkDate(b ?? a);
  if (!end) return null;
  const endYear = Number(end.slice(0, 4));
  let start = b ? parseUkDate(a, endYear) : end;
  if (start && start > end) start = parseUkDate(a, endYear - 1); // e.g. "December — March 2027"
  return start ? { runStart: start < today ? today : start, runEnd: end } : null;
}

const read: SavedReader = (_html, $) => {
  const today = new Date().toISOString().slice(0, 10);
  const out: Event[] = [];
  $(".c-event-card").each((_, el) => {
    const card = $(el);
    const space = cleanText(card.find(".c-event-card__location span span").first().text(), 80);
    if (!OWN_THEATRES.test(space)) return; // tour, West End, cinema, online
    const title = cleanText(card.find(".c-event-card__title").first().text(), 200);
    const url = card.find("a.c-event-card__cover-link").attr("href") ?? card.find("a.c-event-card__btn").attr("href");
    const dates = runDates(card.find(".c-event-card__daterange").text(), today);
    if (!title || !url || !dates) return;
    const srcset = card.find("img").attr("data-srcset") ?? "";
    const image = srcset.match(/(\S+)\s+900w/)?.[1] ?? srcset.match(/(\S+)\s+600w/)?.[1];
    const slug = new URL(url).pathname.split("/").filter(Boolean).at(-1)!;
    const e = finalise({
      id: makeId("national-theatre", slug), venueId: "national-theatre", title, genre: "theatre",
      space: space.replace(/( Theatre)?$/i, " Theatre"),
      description: cleanText(card.find(".c-event-card__description").html(), 500),
      image, url, performances: [], people: [], tags: [], ...dates,
      ...parsePrice(card.find(".c-event-card__price").text()),
    });
    if (e) out.push(e);
  });
  return out;
};
export default read;
