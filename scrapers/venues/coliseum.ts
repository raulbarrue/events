import type { Scraper, Event, Performance } from "../schema.js";
import { get } from "../lib/http.js";
import { makeId, cleanText, londonIso, finalise } from "../lib/util.js";
import * as cheerio from "cheerio";
import pLimit from "p-limit";

// Source: eno.org (londoncoliseum.org and ballet.org.uk are not reachable, so English National Ballet seasons are missing).
const LIST = "https://www.eno.org/whats-on/";

const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const STATUS: Record<string, Performance["status"]> = {
  available: "available", "good-availability": "available", "selling-fast": "limited",
  "limited-tickets": "limited", "limited-availability": "limited", "sold-out": "soldout",
};

/** The performance calendar is embedded as a JSON array of {start, raw_date, availability, ...}. */
function calendar(html: string): { raw_date: string; availability?: string }[] {
  const at = html.indexOf('[{"title":"');
  if (at < 0) return [];
  let depth = 0, inStr = false;
  for (let i = at; i < html.length; i++) {
    const c = html[i];
    if (inStr) { if (c === "\\") i++; else if (c === '"') inStr = false; }
    else if (c === '"') inStr = true;
    else if (c === "[") depth++;
    else if (c === "]" && --depth === 0) return JSON.parse(html.slice(at, i + 1));
  }
  return [];
}

async function scrapeEvent(url: string): Promise<Event | null> {
  const html = await get(url);
  const $ = cheerio.load(html);
  // ENO also presents work elsewhere (Southbank, Manchester): keep Coliseum productions only.
  if (squash($(".event-title__venue-location").first().text()) !== "London Coliseum") return null;
  const title = squash($("h1.page-header__heading").first().text());
  if (!title || /relaxed|schools|abracadopera|tour|talk|workshop/i.test(title)) return null;

  const performances: Performance[] = calendar(html).map((c) => {
    const [d, t] = c.raw_date.split(" ");
    return { start: londonIso(d, t.slice(0, 5)), status: STATUS[c.availability ?? ""] ?? "unknown" };
  });

  // Accessible performances are listed separately with their own date + time.
  const tags = new Set<string>();
  $(".access-box__type").each((_, el) => {
    const label = squash($(el).find("p").first().text());
    const tag = /audio/i.test(label) ? "audio-described" : /caption/i.test(label) ? "captioned" : /relaxed/i.test(label) ? "relaxed" : undefined;
    $(el).find(".access-box__performances a").each((_, a) => {
      const [date, time] = $(a).find("span").map((_, s) => squash($(s).text())).get();
      const m = date?.match(/(\d{1,2}) (\w{3}) (\d{4})/);
      if (!m || !time) return;
      const mon = "JanFebMarAprMayJunJulAugSepOctNovDec".indexOf(m[2]) / 3 + 1;
      const start = londonIso(`${m[3]}-${String(mon).padStart(2, "0")}-${m[1].padStart(2, "0")}`, time);
      const perf = performances.find((p) => p.start === start);
      if (!perf) return;
      perf.note = perf.note ? `${perf.note}, ${label}` : label;
      if (tag) tags.add(tag);
    });
  });

  const people: string[] = [];
  $("li.person h3").each((_, el) => {
    const role = squash($(el).next("p").text());
    if (/^(composer|librettist|conductor|director|choreographer)$/i.test(role)) people.push(squash($(el).text()));
  });
  // Then lead singers, whose "role" is a character name.
  $("li.person h3").each((_, el) => {
    const role = squash($(el).next("p").text());
    if (!/composer|librettist|conductor|director|choreograph|design|movement|translat/i.test(role)) people.push(squash($(el).text()));
  });

  const detail = (name: string) => squash($(".post-detail__heading").filter((_, h) => squash($(h).text()) === name).first().parent().text().replace(name, ""));
  const price = detail("Tickets").match(/from £(\d+(?:\.\d+)?)/i);
  const dur = detail("Running time").match(/(\d+)\s*hr(?:s)?\s*(\d+)?/i);
  const blurb = $(".main-content__text p").filter((_, p) => squash($(p).text()).length > 60).slice(0, 2).map((_, p) => $(p).text()).get().join(" ");
  const strap = squash($(".main-content__intro").first().text());

  return finalise({
    id: makeId("coliseum", new URL(url).pathname.split("/").filter(Boolean).pop()!),
    venueId: "coliseum",
    title,
    subtitle: squash($("h1.page-header__heading").first().prevAll(".surtitle").text()) || strap || undefined,
    genre: "opera",
    space: undefined,
    company: "English National Opera",
    people: [...new Set(people)].slice(0, 8),
    description: cleanText(blurb || strap, 500),
    image: $('meta[property="og:image"]').attr("content"),
    url,
    performances,
    priceMin: price ? Number(price[1]) : undefined,
    durationMins: dur ? Number(dur[1]) * 60 + Number(dur[2] ?? 0) : undefined,
    tags: [...tags],
  });
}

const scraper: Scraper = {
  venueId: "coliseum",
  async scrape() {
    const $ = cheerio.load(await get(LIST));
    const urls = [...new Set($('a[href^="https://www.eno.org/events/"]').map((_, a) => $(a).attr("href")!.split("#")[0]).get())];
    if (!urls.length) throw new Error("no event links on eno.org/whats-on");
    const limit = pLimit(3);
    const events = await Promise.all(urls.map((u) => limit(() => scrapeEvent(u))));
    return events.filter((e): e is Event => e !== null);
  },
};
export default scraper;
