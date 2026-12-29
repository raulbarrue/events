/**
 * Listings from web pages you saved yourself in a browser ("Save page as…").
 * Put the files straight in inbox/, named after the venue: inbox/<venueId>.html or inbox/<venueId>-<anything>.html
 * (e.g. inbox/wigmore-hall-2.html). Sub-folders inbox/<venueId>/ also work.
 * Each venue needs a reader in scrapers/saved/<venueId>.ts:  export default (html: string, file: string) => Event[]
 */
import { readdir, readFile, stat } from "node:fs/promises";
import * as cheerio from "cheerio";
import { Event } from "./schema.js";
import { VENUES } from "./venues.js";

export type SavedReader = (html: string, $: cheerio.CheerioAPI, file: string) => Event[] | Promise<Event[]>;

export async function loadSaved(): Promise<{ events: Event[]; report: Record<string, any> }> {
  const inbox = new URL("../inbox/", import.meta.url);
  const events: Event[] = []; const report: Record<string, any> = {};
  let entries: import("node:fs").Dirent[] = [];
  try { entries = await readdir(inbox, { withFileTypes: true }); } catch { return { events, report }; }
  // Longest ids first so "royal-albert-hall-2.html" isn't mistaken for another venue.
  const ids = VENUES.map((v) => v.id).sort((a, b) => b.length - a.length);
  const byVenue = new Map<string, string[]>();
  const add = (id: string, rel: string) => byVenue.set(id, [...(byVenue.get(id) ?? []), rel]);
  for (const e of entries) {
    if (e.isDirectory()) {
      if (!ids.includes(e.name)) { report[`saved:${e.name}`] = { ok: false, error: "folder name is not a venue id" }; continue; }
      for (const f of await readdir(new URL(`${e.name}/`, inbox))) if (/\.html?$/i.test(f)) add(e.name, `${e.name}/${f}`);
    } else if (/\.html?$/i.test(e.name)) {
      const id = ids.find((i) => e.name.toLowerCase() === `${i}.html` || e.name.toLowerCase() === `${i}.htm` || e.name.toLowerCase().startsWith(`${i}-`));
      if (id) add(id, e.name); else report[`saved:${e.name}`] = { ok: false, error: "file name doesn't start with a venue id" };
    }
  }
  for (const [venueId, files] of byVenue) {
    let reader: SavedReader;
    try { reader = (await import(new URL(`./saved/${venueId}.ts`, import.meta.url).href)).default; }
    catch { report[`saved:${venueId}`] = { ok: false, error: `no reader yet for saved ${venueId} pages (scrapers/saved/${venueId}.ts)` }; continue; }
    const seen = new Set<string>(); let invalid = 0; let newest = 0;
    for (const f of files) {
      const path = new URL(f, inbox);
      newest = Math.max(newest, (await stat(path)).mtimeMs);
      const html = await readFile(path, "utf8");
      for (const r of await reader(html, cheerio.load(html), f)) {
        const p = Event.safeParse(r);
        if (!p.success) { invalid++; continue; }
        if (!seen.has(p.data.id)) { seen.add(p.data.id); events.push(p.data); }
      }
    }
    report[`saved:${venueId}`] = { ok: true, events: seen.size, invalid, files: files.length, newestFile: new Date(newest).toISOString().slice(0, 10) };
  }
  return { events, report };
}
