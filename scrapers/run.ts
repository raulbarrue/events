/**
 * Runs all (or selected) venue scrapers, validates with zod, writes data/events.json + data/report.json.
 *   npx tsx scrapers/run.ts                 # all venues
 *   npx tsx scrapers/run.ts roh barbican    # selected
 *   npx tsx scrapers/run.ts roh --print     # print sample, don't write
 */
import { readdir, writeFile, readFile } from "node:fs/promises";
import { Event, type Scraper } from "./schema.js";
import { VENUES } from "./venues.js";
import { closeBrowser } from "./lib/browser.js";
import { loadManual } from "./manual.js";
import { loadSaved } from "./saved.js";

const args = process.argv.slice(2);
const print = args.includes("--print");
const only = args.filter((a) => !a.startsWith("--"));

const dir = new URL("./venues/", import.meta.url);
const files = (await readdir(dir)).filter((f) => f.endsWith(".ts"));
const scrapers: Scraper[] = [];
for (const f of files) {
  const mod = await import(new URL(f, dir).href);
  const s: Scraper = mod.default;
  if (!s?.venueId) { console.warn(`skip ${f}: no default export`); continue; }
  if (!VENUES.find((v) => v.id === s.venueId)) throw new Error(`${f}: unknown venueId ${s.venueId}`);
  if (!only.length || only.includes(s.venueId)) scrapers.push(s);
}

const outFile = new URL("../data/events.json", import.meta.url);
let previous: Event[] = [];
try { previous = JSON.parse(await readFile(outFile, "utf8")).events ?? []; } catch {}

/** Central quality filter: commercial film-music, tribute and candlelight-style shows are out of scope everywhere. */
const LOWBROW = /\bmusic of (hans )?zimmer|zimmer vs|john williams|film music|movie (music|classics)|symphonic cinema|in concert:? (the )?film|\bcandlelight\b|\btribute\b|\bvs\.? williams|disney|video game|anime|\bABBA\b|queen symphonic|motown|musicals? (gala|in concert)|west end (stars|gala)|conservatory:|drama school|\bstudents?\b production|graduate showcase/i;
const isLowbrow = (e: Event) => LOWBROW.test(`${e.title} ${e.subtitle ?? ""}`);

/** Cosmetic cleanup common to all venues. */
function tidy(e: Event): Event {
  const d = e.description.replace(/\s*[★☆]+\s*/g, " ").replace(/\(\s+/g, "(").replace(/\s+\)/g, ")").replace(/\bthis\s+,/g, "this").replace(/\s+([,.;:])/g, "$1").replace(/\s{2,}/g, " ").trim();
  return { ...e, description: d };
}

const report: Record<string, any> = {};
const fresh: Event[] = [];
await Promise.all(scrapers.map(async (s) => {
  const t0 = Date.now();
  try {
    const raw = await s.scrape();
    const ok: Event[] = []; const errors: string[] = [];
    for (const r of raw) {
      const p = Event.safeParse(r);
      if (p.success) { if (!isLowbrow(p.data)) ok.push(tidy(p.data)); } else errors.push(`${(r as any)?.title ?? "?"}: ${p.error.issues.map((i) => i.path.join(".") + " " + i.message).join("; ")}`);
    }
    const ids = new Set<string>(); const deduped = ok.filter((e) => !ids.has(e.id) && ids.add(e.id));
    fresh.push(...deduped);
    report[s.venueId] = { ok: true, events: deduped.length, withPerformances: deduped.filter((e) => e.performances.length).length, invalid: errors.length, invalidSamples: errors.slice(0, 5), ms: Date.now() - t0 };
  } catch (e: any) {
    report[s.venueId] = { ok: false, error: String(e?.message ?? e).slice(0, 300), ms: Date.now() - t0 };
  }
}));
await closeBrowser();

console.table(Object.fromEntries(Object.entries(report).map(([k, v]) => [k, { ok: v.ok, events: v.events, perfs: v.withPerformances, invalid: v.invalid, err: v.error?.slice(0, 60) }])));

if (print) {
  console.log(JSON.stringify(fresh.slice(0, 3), null, 2));
  for (const [k, v] of Object.entries(report)) if (v.invalidSamples?.length) console.log(k, v.invalidSamples);
} else {
  // Keep previous data for venues that failed this run (or weren't run), so one broken site doesn't empty the listings.
  const ranOk = new Set(Object.entries(report).filter(([, v]) => v.ok && v.events > 0).map(([k]) => k));
  const kept = previous.filter((e) => !ranOk.has(e.venueId));
  // Hand-entered listings (data/manual/*.yaml) are always re-read, replacing their previous version.
  const manual = await loadManual();
  for (const err of manual.errors) console.warn(`manual: ${err}`);
  report.manual = { ok: !manual.errors.length, events: manual.events.length, invalid: manual.errors.length, invalidSamples: manual.errors.slice(0, 10) };
  // Pages saved by hand in inbox/<venue>/ (read by scrapers/saved/<venue>.ts).
  const saved = await loadSaved();
  Object.assign(report, saved.report);
  for (const [k, v] of Object.entries(saved.report)) console.log(k, v.ok ? `${v.events} events from ${v.files} file(s)` : v.error);
  manual.events.push(...saved.events.filter((e) => !manual.events.some((m) => m.id === e.id)));
  const manualIds = new Set(manual.events.map((e) => e.id));
  const scraped = [...kept.filter((e) => !(e as any).manual), ...fresh.filter((e) => ranOk.has(e.venueId))].filter((e) => !manualIds.has(e.id));
  const events = [...scraped, ...manual.events.map((e) => ({ ...e, manual: true }))].sort((a, b) => a.runStart.localeCompare(b.runStart));
  await writeFile(outFile, JSON.stringify({ generatedAt: new Date().toISOString(), events }, null, 1));
  await writeFile(new URL("../data/report.json", import.meta.url), JSON.stringify({ generatedAt: new Date().toISOString(), report }, null, 2));
  console.log(`wrote ${events.length} events`);
}
