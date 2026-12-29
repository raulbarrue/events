// Reader for a saved Royal Albert Hall "What's on" page (inbox/royal-albert-hall*.html).
// The cards are built by JavaScript, so the page must be saved after they have appeared (rendered DOM,
// "Webpage, Complete"). An HTML-source save only holds the {{item.Title}} template and yields nothing.
// Cards carry no genre, so scope is strict keyword matching: classical (incl. Proms), opera and ballet only.
import type { Event, Genre } from "../schema.js";
import type { SavedReader } from "../saved.js";
import { makeId, cleanText, parseUkDate, finalise } from "../lib/util.js";

const BASE = "https://www.royalalberthall.com";
const EXCLUDE = /\b(in concert|live to (film|picture)|film|cirque|comedy|tour|talk|award|awards|jazz|late night|rock|pop|tennis|boxing|wrestling|sumo|graduation)\b/i;
const CLASSICAL = /\b(classical|bbc proms|proms?|orchestra|philharmonic|philharmonia|sinfonia|symphony|concerto|choral|choir|choral society|messiah|requiem|beethoven|mozart|bach|handel|tchaikovsky|vivaldi|verdi|carmina burana)\b/i;

function genreOf(text: string): Genre | null {
  if (EXCLUDE.test(text)) return null;
  if (/\bballet\b/i.test(text)) return "ballet";
  if (/\bopera\b/i.test(text)) return "opera";
  return CLASSICAL.test(text) ? "classical" : null;
}

/** "Tue 5 Jan 2027" | "3 - 7 March 2027" | "30 Jan – 2 Feb 2027" → run dates */
function runDates(text: string): { runStart: string; runEnd: string } | null {
  const [a, b] = text.replace(/\s+/g, " ").trim().split(/\s*(?:[—–-]|\bto\b)\s*/);
  const end = parseUkDate(b ?? a ?? "");
  if (!end) return null;
  if (!b) return { runStart: end, runEnd: end };
  const year = Number(end.slice(0, 4));
  const day = a.match(/^\D*(\d{1,2})\D*$/)?.[1]; // "3 - 7 March": month only on the end date
  let start = day ? `${end.slice(0, 8)}${day.padStart(2, "0")}` : parseUkDate(a, year);
  if (start && start > end) start = parseUkDate(a, year - 1);
  return start ? { runStart: start, runEnd: end } : null;
}

const read: SavedReader = (_html, $) => {
  const out: Event[] = [];
  $(".event-item").each((_, el) => {
    const card = $(el);
    const title = cleanText(card.find(".event-item__title").text(), 200);
    const link = card.find("a.event-item__link").attr("href");
    if (!title || !link || title.includes("{{")) return;
    const prefix = cleanText(card.find(".event-item__prefix").text(), 120);
    const suffix = cleanText(card.find(".event-item__suffix").text(), 120);
    const url = new URL(link, BASE);
    const genre = genreOf(`${prefix} ${title} ${suffix} ${url.pathname.replace(/[/-]/g, " ")}`);
    const dates = runDates(card.find(".event-item__date").text());
    if (!genre || !dates) return;
    // Prefer the widest <source>; a "Complete" save rewrites <img src> to a local file.
    const candidates = card.find("source, img").toArray().flatMap((n) => ($(n).attr("srcset") ?? $(n).attr("src") ?? "").split(",").map((s) => s.trim().split(/\s+/)[0]));
    const image = candidates.filter((s) => /^https?:\/\//.test(s)).at(-1);
    const slug = url.pathname.split("/").filter(Boolean).slice(-2).join("-"); // year + name: Proms titles recur
    const e = finalise({
      id: makeId("royal-albert-hall", slug), venueId: "royal-albert-hall", title,
      subtitle: [prefix, suffix].filter(Boolean).join(" · ") || undefined, genre,
      description: "", image, url: url.href, performances: [], people: [], tags: [], ...dates,
    });
    if (e) out.push(e);
  });
  return out;
};
export default read;
