// Reader for saved Kings Place "What's on" pages (inbox/kings-place*.html). The listing is paginated:
// save every page (kings-place-1.html, kings-place-2.html, …). Classical only.
import type { Event } from "../schema.js";
import type { SavedReader } from "../saved.js";
import { makeId, cleanText, londonIso, finalise } from "../lib/util.js";

const BASE = "https://www.kingsplace.co.uk";
const OTHER_GENRES = ["jazz", "folk", "words", "comedy", "online-events"];

const read: SavedReader = (_html, $) => {
  const bySlug = new Map<string, Omit<Event, "runStart" | "runEnd">>();
  $(".grid-item").each((_, el) => {
    const card = $(el);
    const classes = (card.attr("class") ?? "").split(/\s+/);
    if (!classes.includes("classical") || OTHER_GENRES.some((g) => classes.includes(g))) return;
    const title = cleanText(card.find(".grid-item__title").text(), 200);
    const link = card.find("a.fom").attr("href");
    if (!title || !link || /\b(talk|workshop|masterclass|in conversation)\b/i.test(title)) return;
    const url = new URL(link, BASE);
    const slug = url.pathname.split("/").filter(Boolean).at(-1)!;
    // <time datetime="2027-12-12 19:30:00"> is London wall-clock time.
    const performances = card.find("time.grid-item__date").toArray().flatMap((t) => {
      const m = $(t).attr("datetime")?.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/);
      return m && $(t).find(".time").text().trim() ? [{ start: londonIso(m[1], m[2]) }] : [];
    });
    const seen = bySlug.get(slug);
    if (seen) { seen.performances.push(...performances); return; }
    const series = card.find(".grid-item__sub_title a").toArray().map((a) => cleanText($(a).text(), 80)).filter((s) => s !== "Classical").join(" / ");
    const src = card.find(".bgload").attr("data-src");
    bySlug.set(slug, {
      id: makeId("kings-place", slug), venueId: "kings-place", title, subtitle: series || undefined, genre: "classical",
      description: cleanText(card.find(".synop").html(), 500),
      image: src ? new URL(src, BASE).href : undefined, url: url.href,
      performances, people: [], tags: classes.includes("family") ? ["family"] : [],
    });
  });
  return [...bySlug.values()].map(finalise).filter((e): e is Event => e !== null);
};
export default read;
