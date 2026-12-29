// Reader for a saved Young Vic "What's On" page (inbox/young-vic*.html).
// Keeps only productions in the Young Vic's own spaces; NT at Home streams and off-site shows are skipped.
// The listing gives run dates only (no performance times, prices or blurbs).
import type { Event } from "../schema.js";
import type { SavedReader } from "../saved.js";
import { makeId, cleanText, parseUkDate, finalise } from "../lib/util.js";

const BASE = "https://www.youngvic.org";
// "Young Vic" is used when no particular room is named.
const OWN_SPACES = /^(Main House|(The )?(Maria|Clare)( Theatre| Studio)?|Young Vic)$/i;
const NOT_A_PRODUCTION = /workshop|taking part|\btalk\b|in conversation|\btour\b|participation/i;

/** <time datetime> pair, or text like "13 NOV 2026 - 9 JAN 2027" | "Until 9 Jan 2027". */
function runDates(times: string[], text: string, today: string): { runStart: string; runEnd: string } | null {
  let start: string | undefined, end: string | undefined;
  if (times.length > 1) [start, end] = [times[0].slice(0, 10), times.at(-1)!.slice(0, 10)];
  else {
    const t = text.replace(/\s+/g, " ").trim();
    const until = t.match(/^(?:Now playing )?until (.+)$/i);
    const [a, b] = t.split(/\s*[—–-]\s*/);
    end = parseUkDate(until ? until[1] : b ?? a);
    if (!end) return null;
    const endYear = Number(end.slice(0, 4));
    start = until ? today : b ? parseUkDate(a, endYear) : end;
    if (start && start > end) start = parseUkDate(a, endYear - 1);
  }
  return start && end ? { runStart: start < today ? today : start, runEnd: end } : null;
}

const read: SavedReader = (_html, $) => {
  const today = new Date().toISOString().slice(0, 10);
  const out: Event[] = [];
  $(".c-event-card").each((_, el) => {
    const card = $(el);
    const space = cleanText(card.find(".c-event-card__event-venue").first().text(), 80);
    if (!OWN_SPACES.test(space)) return;
    const title = cleanText(card.find(".c-event-card__title").first().text(), 200);
    const href = card.find("a.c-event-card__cover-link").attr("href");
    const time = card.find(".c-event-card__time");
    const dates = runDates(time.find("time").map((_, t) => $(t).attr("datetime") ?? "").get(), time.text(), today);
    if (!title || !href || !dates || NOT_A_PRODUCTION.test(title)) return;
    const url = new URL(href, BASE).href;
    const srcset = card.find('source[type="image/jpeg"]').attr("srcset") ?? card.find("img").attr("srcset") ?? "";
    const largest = srcset.split(",").map((s) => s.trim().split(/\s+/)[0]).filter(Boolean).at(-1);
    const slug = new URL(url).pathname.split("/").filter(Boolean).at(-1)!;
    const e = finalise({
      id: makeId("young-vic", slug), venueId: "young-vic", title, genre: "theatre",
      space: /^Young Vic$/i.test(space) ? undefined : space.replace(/^The /i, ""),
      description: "", image: largest ? new URL(largest, BASE).href : undefined,
      url, performances: [], people: [], tags: [], ...dates,
    });
    if (e) out.push(e); // the featured show appears twice; the loader de-duplicates by id
  });
  return out;
};
export default read;
