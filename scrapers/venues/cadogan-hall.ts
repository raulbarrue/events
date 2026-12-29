import pLimit from "p-limit";
import * as cheerio from "cheerio";
import type { Scraper, Event, Genre } from "../schema.js";
import { get, getDom } from "../lib/http.js";
import { makeId, cleanText, londonIso, parsePrice, parseUkDate, finalise } from "../lib/util.js";

// Source: server-rendered What's On / genre pages (?results=all) + event detail pages.
const BASE = "https://cadoganhall.com/whats-on/";
const INCLUDE = ["orchestral", "choral-opera-vocal", "early-music", "chamber-recital", "dance-performance"];
const EXCLUDE = ["classical-crossover", "musical-theatre", "rock-pop", "jazz-blues", "folk-world", "comedy", "spoken-word-literature"];
/** Film screenings, pop/gospel/community-chorus shows and family shows that are also filed under an included genre. */
const NOT_OURS = /metropolis|zog and|cotton club|gospel|pink singers|gay men|big band|morricone/i;
const OPERA = /madama butterfly|freisch|il corsaro|opera gala|national opera studio/i;

async function slugs(genre: string): Promise<string[]> {
  const $ = await getDom(`${BASE}genres/${genre}/?results=all`);
  return $("a.c-event-item__link-wrap").map((_, a) => $(a).attr("href")!).get();
}

/** "Wednesday 20 January 2027, 7.30pm" → ["2027-01-20", "19:30"] */
function parseWhen(s: string): { date?: string; time?: string } {
  const date = parseUkDate(s);
  const t = s.match(/(\d{1,2})(?:[.:](\d{2}))?\s*(am|pm)/i);
  if (!t) return { date };
  const h = (Number(t[1]) % 12) + (t[3].toLowerCase() === "pm" ? 12 : 0);
  return { date, time: `${String(h).padStart(2, "0")}:${t[2] ?? "00"}` };
}

/** Names are the <strong> runs in the programme / performer boxes. */
function strongs($: cheerio.CheerioAPI, sel: string): string[] {
  return $(sel).find("strong, b").filter((_, el) => !$(el).find("em, i").length && !$(el).closest("em, i").length).map((_, el) => cleanText($(el).text(), 80).replace(/[,:;]+$/, "")).get().filter(Boolean);
}

async function scrapeEvent(url: string): Promise<Event | null> {
  const $ = await getDom(url);
  const title = cleanText($("h1.c-prod__heading").text(), 200);
  const subtitle = cleanText($(".c-prod__subheading").first().text(), 200) || undefined;
  if (!title || NOT_OURS.test(`${title} ${subtitle ?? ""} ${url}`)) return null;

  const dateText = $(".c-prod__date").first().text().trim();
  const parts = dateText.split(/\s+[-–]\s+/);
  const first = parseWhen(parts[0]);
  const last = parseWhen(parts.at(-1)!);
  if (!first.date) return null;

  const masthead = $(".c-prod__masthead");
  const soldOut = /sold out/i.test(masthead.find(".c-event-buttons__row").text());
  const limited = masthead.find(".c-btn--limited").length > 0;
  // A date range gives only first/last times, so list performances only for single-date events.
  const performances: Event["performances"] = parts.length === 1 && first.time
    ? [{ start: londonIso(first.date, first.time), status: soldOut ? "soldout" : limited ? "limited" : "unknown" }]
    : [];

  const body = $("#details .c-content-style").not(".c-prod__links-wrap").first()
    .find("p").map((_, p) => $(p).text().trim()).get()
    .filter((t) => t.length > 40 && !/waiting list|recommended age|box office|transaction fee/i.test(t));
  const description = cleanText(body.join(" ") || $('meta[property="og:description"]').attr("content"), 500);

  const performers = strongs($, ".prod__performers");
  const composers = strongs($, ".prod__programme");
  const company = performers.find((n) => /orchestra|philharmon|sinfonia|choir|chorus|sixteen|scholars|mozartists|opera|ensemble|concertante/i.test(n));
  const people = [...new Set([...composers.slice(0, 4), ...performers.filter((n) => n !== company)])].slice(0, 8);

  const prices = parsePrice($(".c-prod__price-list").first().text() || masthead.find(".c-prod__prices").text().replace(/\(.*\)/, ""));
  const mins = $(".c-prod__duration").text().match(/(\d+)\s*hours?(?:\s*(\d+)\s*min)?/i);
  const head = `${title} ${subtitle ?? ""}`;
  const genre: Genre = /ballet/i.test(head) ? "ballet" : OPERA.test(head) ? "opera" : "classical";

  return finalise({
    id: makeId("cadogan-hall", new URL(url).pathname.split("/").filter(Boolean).pop()!),
    venueId: "cadogan-hall", title, subtitle, genre, company, people, description, url,
    image: masthead.find(".c-prod__img img").attr("src") || undefined,
    performances, runStart: first.date, runEnd: last.date ?? first.date,
    durationMins: mins ? Number(mins[1]) * 60 + Number(mins[2] ?? 0) : undefined,
    ...prices, tags: /world premiere/i.test($(".prod__programme").text()) ? ["premiere"] : [],
  });
}

const scraper: Scraper = {
  venueId: "cadogan-hall",
  async scrape() {
    const excluded = new Set((await Promise.all(EXCLUDE.map(slugs))).flat());
    const urls = [...new Set((await Promise.all(INCLUDE.map(slugs))).flat())].filter((u) => !excluded.has(u));
    if (!urls.length) throw new Error("cadogan-hall: no events found");
    const limit = pLimit(4);
    const events = await Promise.all(urls.slice(0, 150).map((u) => limit(() => scrapeEvent(u).catch((e) => (console.warn(String(e)), null)))));
    return events.filter((e): e is Event => !!e);
  },
};
export default scraper;
