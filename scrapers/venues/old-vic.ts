// Plain GETs of the venue's /stage/ pages. Dated performances live on my.oldvictheatre.com,
// which we don't query, so only run ranges are emitted.
import type { Scraper, Event } from "../schema.js";
import { getDom } from "../lib/http.js";
import { makeId, cleanText, parseUkDate, parsePrice, finalise } from "../lib/util.js";

const BASE = "https://www.oldvictheatre.com";

const titleCase = (s: string) =>
  s !== s.toUpperCase() ? s : s.toLowerCase().replace(/(^|[\s(–-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
    .replace(/\b(Ii|Iii|Iv|Vi|Vii|Viii)\b/g, (m) => m.toUpperCase());

/** "10 Apr–29 May 2027", "10 Nov 2026–09 Jan 2027" */
function parseRange(s: string) {
  const [a, b = a] = s.split(/\s*[–—-]\s*/);
  const runEnd = parseUkDate(b);
  if (!runEnd) return {};
  const full = /[A-Za-z]/.test(a) ? a : `${a} ${b.replace(/^\d+\s*/, "")}`;
  const runStart = parseUkDate(full, Number(runEnd.slice(0, 4)));
  return { runStart, runEnd };
}

function duration(s: string): number | undefined {
  const words: Record<string, string> = { one: "1", two: "2", three: "3", four: "4" };
  const t = s.toLowerCase().replace(/\b(one|two|three|four)\b/g, (w) => words[w]);
  const h = t.match(/(\d)\s*hours?/), m = t.match(/(\d{1,2})\s*min/);
  if (!h) return;
  // ignore the interval length when no show minutes are given ("two hours, including a 20-minute interval")
  const mins = m && !/including|interval/.test(t.slice(h.index! + h[0].length, m.index)) ? Number(m[1]) : 0;
  return Number(h[1]) * 60 + mins;
}

const scraper: Scraper = {
  venueId: "old-vic",
  async scrape() {
    const index = await getDom(`${BASE}/stage/`);
    const urls = [...new Set(index(`a[href^="${BASE}/stage/"]`).map((_, a) => index(a).attr("href")!).get())]
      .filter((u) => u !== `${BASE}/stage/` && !/schools|storytelling|choirs|tour|talk|workshop/.test(u));
    if (!urls.length) throw new Error("no productions found");

    const events: (Event | null)[] = [];
    for (const url of urls) {
      const $ = await getDom(url);
      const title = titleCase(cleanText($(".event-hero-right__heading").first().text()));
      const { runStart, runEnd } = parseRange($(".event-hero-right__dates").first().text().trim());
      if (!title || !runStart) continue;

      const paras = $("h2.text-block__block-title").filter((_, h) => /about the show/i.test($(h).text()))
        .first().parent().find("p").map((_, p) => cleanText($(p).html(), 600)).get();
      const description = cleanText(paras.filter((p) => p.length > 60).slice(0, 2).join(" "), 500).replace(/ ’(?=\s)/g, "’");

      const segment = (name: RegExp) => $("h3.essential-information__segment-header")
        .filter((_, h) => name.test($(h).text())).first().parent().text();
      const priceText = $("body").text().match(/(?:Previews|Off-peak|Peak):\s*£[^\n]+/gi)?.join(" ");

      // cast first, then writer/director from the creative team
      const credits = $(".creative-list__name-container").map((_, el) => ({
        name: cleanText($(el).find(".creative-list__name").text()),
        role: cleanText($(el).parent().find(".creative-list__role").first().text()),
      })).get();
      const creative = /^(set|costume|lighting|sound|casting|intimacy|fights?|movement|video|design|assistant|associate|voice|dialect|wigs|illusion|children|casting)/i;
      const leads = credits.filter((c) => /director|writer|author|adapt|composer|music|lyrics|book|playwright|^by$/i.test(c.role) && !creative.test(c.role) && !/(movement|children|resident|dialect|fight|intimacy|associate|assistant)/i.test(c.role))
        // writers and the show director before music staff
        .sort((a, b) => Number(/music (director|supervisor)|musical/i.test(a.role)) - Number(/music (director|supervisor)|musical/i.test(b.role)));
      const cast = $("h2").filter((_, h) => $(h).text().trim() === "Cast").closest(".creative-list")
        .find(".creative-list__name").map((_, n) => cleanText($(n).text())).get();
      const people = [...new Set([...leads.map((c) => c.name), ...cast])].filter(Boolean).slice(0, 8);

      const body = $("body").text();
      const tags = [
        /Audio Described\s*:/i.test(body) && "audio-described",
        /Captioned\s*:/i.test(body) && "captioned",
        /Relaxed[^\n:]*:/i.test(body) && "relaxed",
      ].filter(Boolean) as string[];

      events.push(finalise({
        id: makeId("old-vic", new URL(url).pathname.split("/").filter(Boolean).at(-1)!),
        venueId: "old-vic", title, genre: "theatre", people, description, url,
        image: $(".hero img").first().attr("src") || undefined,
        performances: [], runStart, runEnd, tags,
        durationMins: duration(segment(/running time/i)),
        ...parsePrice(priceText),
      }));
    }
    return events.filter((e): e is Event => !!e);
  },
};
export default scraper;
