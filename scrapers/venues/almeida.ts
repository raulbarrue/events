// Plain GETs of /whats-on/ and each production page. The performance calendar is loaded from
// /admin/…/admin-ajax.php, which robots.txt disallows, so only run ranges are emitted.
import type { Scraper, Event } from "../schema.js";
import { getDom } from "../lib/http.js";
import { makeId, cleanText, parseUkDate, parsePrice, finalise } from "../lib/util.js";

const BASE = "https://almeida.co.uk";
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "Thu 14 Jan – Sat 13 Mar 2027", "Mon 22 Mar - Sat 22 May", "Jun - Jul 2027", "Dec 2027 - Jan 2028".
 *  Month-only ranges map to first/last day of month (flagged approx). Vaguer strings → null. */
function parseRange(s: string) {
  const parts = s.split(/\s*[–—-]\s*/);
  if (parts.length !== 2) return null;
  const [a, b] = parts;
  const month = (x: string) => x.match(/^([A-Za-z]{3,9})(?:\s+(\d{4}))?$/);
  const ma = month(a), mb = month(b);
  if (ma && mb?.[2]) {
    const i = MONTHS.indexOf(ma[1].slice(0, 3).toLowerCase()), j = MONTHS.indexOf(mb[1].slice(0, 3).toLowerCase());
    if (i < 0 || j < 0) return null;
    const y1 = Number(ma[2] ?? mb[2]), y2 = Number(mb[2]);
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    return { runStart: iso(new Date(Date.UTC(y1, i, 1))), runEnd: iso(new Date(Date.UTC(y2, j + 1, 0))), approx: true };
  }
  const year = b.match(/\d{4}/)?.[0];
  const runStart = parseUkDate(a, /\d{4}/.test(a) || !year ? undefined : Number(year));
  if (!runStart) return null;
  let runEnd = parseUkDate(b, year ? undefined : Number(runStart.slice(0, 4)));
  if (runEnd && runEnd < runStart && !year) runEnd = `${Number(runEnd.slice(0, 4)) + 1}${runEnd.slice(4)}`;
  return runEnd ? { runStart, runEnd, approx: false } : null;
}

const scraper: Scraper = {
  venueId: "almeida",
  async scrape() {
    const index = await getDom(`${BASE}/whats-on/`);
    const cards = index(".c-event-card").map((_, el) => ({
      url: index(el).find("a.c-event-card__permalink").attr("href") ?? "",
      title: cleanText(index(el).find(".c-event-card__title").text()),
      range: cleanText(index(el).find(".c-event-card__daterange").text()),
      text: index(el).text(),
    })).get();
    if (!cards.length) throw new Error("no event cards found");

    const events: (Event | null)[] = [];
    for (const c of cards) {
      // Skip tours/dinners, the trilogy wrapper (its plays are listed singly) and off-site transfers.
      if (!c.url.startsWith(`${BASE}/whats-on/`) || /\btour\b|dinner|trilogy|talk|workshop|festival/i.test(`${c.title} ${c.url}`) || /Book via/i.test(c.text)) continue;
      const range = parseRange(c.range);
      if (!range) continue;
      const $ = await getDom(c.url);

      const paras = $(".c-event-details__info p").map((_, p) => cleanText($(p).html(), 600)).get();
      let description = paras.filter((p) => p.length > 60 && !/★|Sign up/.test(p)).slice(0, 2).join(" ");

      const people = $(".c-single-bio").map((_, el) => ({
        name: cleanText($(el).find(".c-col-title").first().text()),
        role: cleanText($(el).find(".c-col-subtitle").first().text()),
        cast: $(el).closest('[data-content="cast"]').length > 0,
      })).get().filter((p) => p.name && (p.cast || /writer|director|composer|music|lyric|book|adapt|^by$/i.test(p.role)) && !/assistant|associate|casting|movement|fight/i.test(p.role))
        .map((p) => p.name);

      const info = $(".c-event-details__booking").text();
      const time = info.match(/Running Time\s*Approximately\s+(\d)\s*hours?(?:\s*(?:and\s*)?(\d{1,2})\s*min)?/i);

      events.push(finalise({
        id: makeId("almeida", new URL(c.url).pathname.split("/").filter(Boolean).at(-1)!),
        venueId: "almeida", title: c.title, genre: "theatre",
        subtitle: cleanText($(".c-masthead__subtitle").first().text(), 200) || undefined,
        people: [...new Set(people)].slice(0, 8),
        description: cleanText(description, 500),
        image: $('meta[property="og:image"]').attr("content") || undefined,
        url: c.url, performances: [], runStart: range.runStart, runEnd: range.runEnd, datesApproximate: range.approx || undefined, tags: [],
        durationMins: time ? Number(time[1]) * 60 + Number(time[2] ?? 0) : undefined,
        ...parsePrice(info),
      }));
    }
    return events.filter((e): e is Event => !!e);
  },
};
export default scraper;
