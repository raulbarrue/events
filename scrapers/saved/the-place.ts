// Reader for a saved The Place "What's On" page (inbox/the-place*.html).
// Keeps only performances at The Place; course open days, information sessions, tour dates and the
// Resolution festival overview card are skipped.
// Each card carries a list of performance dates (one entry per show) but times only for the first and last.
import type { Event } from "../schema.js";
import type { SavedReader } from "../saved.js";
import { makeId, cleanText, finalise } from "../lib/util.js";

const NOT_A_SHOW = /information session|open day|experience day|open studio|workshop|\bclass(es)?\b|\bcourses?\b|\bcpd\b|\btalks?\b|audition|advanced training/i;
const FESTIVAL_PAGES = /^resolution-\d{4}$/;

const read: SavedReader = (_html, $) => {
  const out: Event[] = [];
  $("a.c-event-card").each((_, el) => {
    const card = $(el);
    // The <li> holds the filter data: showEvent({'categories':[…],'venues':[…],'dates':[…]}, id)
    const filter = card.closest("li").attr("v-if") ?? "";
    const list = (key: string) => [...(filter.match(new RegExp(`'${key}':\\s*\\[([^\\]]*)\\]`))?.[1] ?? "").matchAll(/'([^']+)'/g)].map((m) => m[1]);
    if (!list("venues").includes("atThePlace")) return; // online or on tour

    const title = cleanText(card.find(".c-event-card__title").text(), 200);
    const subtitle = cleanText(card.find(".c-event-card__subtitle").text(), 200);
    const href = card.attr("href");
    if (!title || !href || NOT_A_SHOW.test(`${title} ${subtitle}`)) return;
    const url = new URL(href, "https://theplace.org.uk/").href;
    const slug = new URL(url).pathname.split("/").filter(Boolean).at(-1)!;
    if (FESTIVAL_PAGES.test(slug)) return;

    // e.g. 2027-05-28T18:30:00+01:00
    const times = card.find("time[datetime]").map((_, t) => $(t).attr("datetime")!).get();
    const dates = list("dates").sort();
    const days = dates.length ? dates : times.map((t) => t.slice(0, 10));
    if (!days.length) return;
    // Only list performances when the file gives a time for every one; otherwise just the run dates.
    const complete = times.length === days.length && times.every((t, i) => t.startsWith(days[i]));

    const e = finalise({
      id: makeId("the-place", slug), venueId: "the-place", title, genre: "dance",
      subtitle: subtitle || undefined,
      description: "",
      image: card.find("img").attr("src"), url,
      performances: complete ? times.map((start) => ({ start })) : [],
      runStart: days[0], runEnd: days.at(-1),
      people: [], tags: list("categories").includes("family") ? ["family"] : [],
    });
    if (e) out.push(e);
  });
  return out;
};
export default read;
