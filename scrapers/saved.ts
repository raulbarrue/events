/**
 * Listings from web pages you saved yourself in a browser ("Save page as…").
 * Put the files in inbox/<venueId>/ (e.g. inbox/wigmore-hall/whats-on-jan.html).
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
  let dirs: string[] = [];
  try { dirs = (await readdir(inbox, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return { events, report }; }
  for (const venueId of dirs) {
    if (!VENUES.find((v) => v.id === venueId)) { report[`saved:${venueId}`] = { ok: false, error: "unknown venue folder name" }; continue; }
    const files = (await readdir(new URL(`${venueId}/`, inbox))).filter((f) => /\.html?$/i.test(f));
    if (!files.length) continue;
    let reader: SavedReader;
    try { reader = (await import(new URL(`./saved/${venueId}.ts`, import.meta.url).href)).default; }
    catch { report[`saved:${venueId}`] = { ok: false, error: `no reader yet for saved ${venueId} pages (scrapers/saved/${venueId}.ts)` }; continue; }
    const seen = new Set<string>(); let invalid = 0; let newest = 0;
    for (const f of files) {
      const path = new URL(`${venueId}/${f}`, inbox);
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
