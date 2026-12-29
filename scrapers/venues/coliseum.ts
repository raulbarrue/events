import type { Scraper, Event, Performance } from "../schema.js";
import { get } from "../lib/http.js";
import { makeId, cleanText, londonIso, finalise } from "../lib/util.js";
import * as cheerio from "cheerio";
import pLimit from "p-limit";

// Sources: eno.org for English National Opera; londoncoliseum.org (same page template) for English National Ballet
// and visiting ballet/opera companies. Musicals, concerts and other hires are deliberately left out.
const LIST = "https://www.eno.org/whats-on/";
const COLISEUM_LIST = "https://londoncoliseum.org/whats-on/";
const ENB = "English National Ballet";

const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const STATUS: Record<string, Performance["status"]> = {
  available: "available", "good-availability": "available", "selling-fast": "limited",
  "limited-tickets": "limited", "limited-availability": "limited", "last-few": "limited", "sold-out": "soldout",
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

async function scrapeEvent(url: string, source: "eno" | "hall"): Promise<Event | null> {
  const html = await get(url);
  const $ = cheerio.load(html);
  const title = squash($("h1.page-header__heading").last().text());
  if (!title || /relaxed|schools|abracadopera|tour|talk|workshop/i.test(title)) return null;
  const surtitle = squash($("h1.page-header__heading").first().prevAll(".surtitle").text());

  let genre: "opera" | "ballet" = "opera";
  let company: string | undefined = "English National Opera";
  if (source === "eno") {
    // ENO also presents work elsewhere (Southbank, Manchester).
    if (squash($(".event-title__venue-location").first().text()) !== "London Coliseum") return null;
  } else {
    const headline = `${title} ${surtitle} ${squash($(".main-content__intro").first().text())}`;
    if (/musical|concert|\brock\b/i.test(`${url} ${headline}`)) return null;
    if (/\bballet\b/i.test(headline)) genre = "ballet";
    else if (!/\bopera\b/i.test(headline)) return null;
    company = surtitle || undefined;
  }
  const ballet = genre === "ballet";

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
    if (/^(composer|music|librettist|conductor|director|choreographer|choreography|choreography and concept)$/i.test(role)) people.push(squash($(el).text()));
  });
  // Then lead singers, whose "role" is a character name.
  $("li.person h3").each((_, el) => {
    const role = squash($(el).next("p").text());
    if (!ballet && !/composer|librettist|conductor|director|choreograph|design|movement|translat/i.test(role)) people.push(squash($(el).text()));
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
    subtitle: (company === ENB ? strap : surtitle || strap) || undefined,
    genre,
    space: undefined,
    company,
    people: [...new Set(people)].slice(0, 8),
    description: cleanText(blurb || strap, 500),
    image: $('meta[property="og:image"]').attr("content")?.replace(/^http:/, "https:"),
    url,
    performances,
    priceMin: price ? Number(price[1]) : undefined,
    durationMins: dur ? Number(dur[1]) * 60 + Number(dur[2] ?? 0) : undefined,
    tags: [...tags, ...(/for all the family/i.test(strap) ? ["family"] : [])],
  });
}

async function eventLinks(list: string, prefix: string): Promise<string[]> {
  const $ = cheerio.load(await get(list));
  const urls = [...new Set($(`a[href^="${prefix}"]`).map((_, a) => $(a).attr("href")!.split("#")[0]).get())];
  if (!urls.length) throw new Error(`no event links on ${list}`);
  return urls;
}

const scraper: Scraper = {
  venueId: "coliseum",
  async scrape() {
    const eno = await eventLinks(LIST, "https://www.eno.org/events/");
    // ENO productions also appear on the hall's own list; take those from eno.org only.
    const slug = (u: string) => new URL(u).pathname;
    const enoSlugs = new Set(eno.map(slug));
    const hall = (await eventLinks(COLISEUM_LIST, "https://londoncoliseum.org/events/")).filter((u) => !enoSlugs.has(slug(u)));
    const limit = pLimit(3);
    const events = await Promise.all([
      ...eno.map((u) => limit(() => scrapeEvent(u, "eno"))),
      ...hall.map((u) => limit(() => scrapeEvent(u, "hall"))),
    ]);
    return events.filter((e): e is Event => e !== null);
  },
};
export default scraper;
