import type { Scraper, Event, Genre, Performance } from "../schema.js";
import pLimit from "p-limit";
import { getDom } from "../lib/http.js";
import { makeId, cleanText, londonIso, parsePrice, parseUkDate, finalise } from "../lib/util.js";

const BASE = "https://wiltons.org.uk/whats-on/";
// Venue's own category filters. Anything only in other categories is never looked at.
const WANTED = ["opera", "theatre", "musical-theatre", "new-writing", "music", "family"];
const BANNED = ["comedy", "cabaret", "magic", "film", "heritage-tour", "music-hall"];
const OUT_OF_SCOPE = /in conversation|\btalks?\b|improvis|stand-up|cabaret|burlesque|eurovision|big band|\bjazz\b|\bswing\b|sing-a-long|comedy (sketches|legends)/i;

/** Returns null when the show is outside our art forms. */
function genreFor(cats: string[], text: string): Genre | null {
  if (cats.some((c) => BANNED.includes(c)) || OUT_OF_SCOPE.test(text)) return null;
  if (cats.includes("opera")) return "opera";
  if (cats.includes("theatre") || cats.includes("new-writing")) return "theatre";
  // "music" and "family" are mostly gigs/craft here, so require a positive signal.
  if (/choreograph/i.test(text)) return "dance";
  if (/classical|orchestra|string quartet|recital|baroque|chamber music/i.test(text)) return "classical";
  return null;
}

async function listing(query: string) {
  const out: { url: string; slug: string; title: string }[] = [];
  const seen = new Set<string>();
  for (let page = 1; page <= 10; page++) {
    const $ = await getDom(`${BASE}?${query}event-page=${page}`);
    let added = 0;
    $("li.WhatsonItem h3 a").each((_, a) => {
      const url = ($(a).attr("href") ?? "").replace(/\/+$/, "/");
      const slug = url.split("/").at(-2);
      if (!slug || seen.has(slug)) return;
      seen.add(slug); added++;
      out.push({ url, slug, title: cleanText($(a).text(), 200) });
    });
    if (!added) break;
  }
  return out;
}

const STATUS: [RegExp, Performance["status"]][] = [
  [/sold/i, "soldout"], [/limited|selling|last/i, "limited"], [/book|available/i, "available"],
];

async function detail(item: { url: string; slug: string; title: string }, cats: string[]): Promise<Event | null> {
  const $ = await getDom(item.url);
  const body = $(".whatson-event-details-content").first();
  const paras = body.find("p").map((_, p) => cleanText($(p).text(), 2000)).get().filter(Boolean);
  const head = cleanText(body.find("h2, h3").first().text(), 200);
  const text = `${item.title} ${head} ${paras.join(" ")}`;
  const genre = genreFor(cats, text);
  if (!genre) return null;

  // Ticket status is embedded as initial Vue state, keyed by instance id.
  const statuses = new Map<string, string>();
  for (const m of $.html().matchAll(/(spektrix_instance_id_\w+?_status):\s*'([^']*)'/g)) statuses.set(m[1], m[2]);

  const performances: Performance[] = [];
  $("#datetime_tbody_web tr").each((_, tr) => {
    const cells = $(tr).find("td");
    const date = parseUkDate(cells.eq(0).text());
    const t = cells.eq(1).text().trim().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*([ap])m/i);
    if (!date || !t) return;
    const hour = (Number(t[1]) % 12) + (t[3].toLowerCase() === "p" ? 12 : 0);
    const key = $(tr).html()?.match(/spektrix_instance_id_\w+?_status/)?.[0];
    const raw = (key && statuses.get(key)) || "";
    const note = cleanText(cells.slice(2, -1).text(), 100);
    performances.push({
      start: londonIso(date, `${String(hour).padStart(2, "0")}:${t[2] ?? "00"}`),
      status: STATUS.find(([re]) => re.test(raw))?.[1] ?? "unknown",
      ...(note ? { note } : {}),
    });
  });

  const info = $(".whatson-single-page-date-time").first();
  const fullPrice = info.find("p").first().text().split("|")[0];
  const run = info.text().match(/Running time:\s*(?:(\d+)\s*hours?)?\s*(?:and\s*)?(?:(\d+)\s*min)?/i);
  const durationMins = run ? Number(run[1] ?? 0) * 60 + Number(run[2] ?? 0) : 0;

  // Skip press quotes, star ratings and "X presents" lines when building the blurb.
  const blurb = paras.filter((p) => p.length > 60 && !/^[“"‘'★]|^Presented by|^Photo|★/.test(p)).slice(0, 3).join(" ");
  const company = text.match(/(Opera della Luna|Charles Court Opera|The Fourth Choir|Proteus)/)?.[1];
  // Match credits line by line so a name can't run into the next sentence.
  const lines = body.clone();
  lines.find("br").replaceWith("\n");
  lines.find("p, h2, h3, div").append("\n");
  const people = lines.text().split("\n").flatMap((line) => [...line.replace(/\s+/g, " ").matchAll(
    /(?:[Dd]irected (?:(?:&|and) choreographed )?by(?: CCO’s Artistic Director,)?|Director:|^\s*By|acclaimed writer)\s+([A-Z][\p{L}’'-]+(?: [A-Z][\p{L}’'-]+){1,2})/gu)].map((m) => m[1]));
  const subtitle = head && !/^(presented by|the little match girl)/i.test(head) && head.toLowerCase() !== item.title.toLowerCase() && head.length < 80 ? head : company;

  const tags: string[] = [];
  if (cats.includes("family")) tags.push("family");

  return finalise({
    id: makeId("wiltons", item.slug),
    venueId: "wiltons",
    title: item.title,
    subtitle,
    genre,
    company,
    people: [...new Set(people)].filter((n) => !/Award|winning/i.test(n)).slice(0, 8),
    description: cleanText(blurb, 500),
    image: $('meta[property="og:image"]').attr("content") || $(".EvntD_img img").attr("src") || undefined,
    url: item.url,
    performances,
    ...parsePrice(fullPrice),
    durationMins: durationMins || undefined,
    tags,
  });
}

const scraper: Scraper = {
  venueId: "wiltons",
  async scrape() {
    const limit = pLimit(4);
    const cats = new Map<string, string[]>();
    const items = new Map<string, { url: string; slug: string; title: string }>();
    await Promise.all([...WANTED, ...BANNED].map((c) => limit(async () => {
      for (const it of await listing(`category=${c}&`)) {
        cats.set(it.slug, [...(cats.get(it.slug) ?? []), c]);
        if (WANTED.includes(c)) items.set(it.slug, it);
      }
    })));
    if (!items.size) throw new Error("wiltons: no listings found");
    const events = await Promise.all([...items.values()].map((it) => limit(() => detail(it, cats.get(it.slug)!))));
    return events.filter((e): e is Event => !!e);
  },
};
export default scraper;
