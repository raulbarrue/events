/**
 * Hand-entered listings for venues we can't read automatically.
 * One YAML file per venue in data/manual/<venueId>.yaml (files starting with "_" are ignored).
 * See data/manual/_template.yaml for the format.
 */
import { readdir, readFile } from "node:fs/promises";
import { parse } from "yaml";
import { Event, Genre } from "./schema.js";
import { VENUES } from "./venues.js";
import { makeId, londonIso, parsePrice, finalise } from "./lib/util.js";

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** "Mon-Sat 19:30; Thu, Sat 14:00" → [{days:Set, time}] */
function parseTimes(spec: string): { days: Set<number>; time: string }[] {
  return spec.split(";").map((part) => part.trim()).filter(Boolean).map((part) => {
    const m = part.match(/^(.*?)\s*(\d{1,2})[:.](\d{2})$/);
    if (!m) throw new Error(`can't read times "${part}" (expected e.g. "Mon-Sat 19:30")`);
    const time = `${m[2].padStart(2, "0")}:${m[3]}`;
    const days = new Set<number>();
    const dayText = m[1].toLowerCase().replace(/\s+/g, "");
    if (!dayText || dayText === "daily" || dayText === "every day") DAYS.forEach((_, i) => days.add(i));
    else for (const chunk of dayText.split(/[,&]/)) {
      const [a, b] = chunk.split(/[-–]/).map((d) => DAYS.indexOf(d.slice(0, 3)));
      if (a < 0 || (b !== undefined && b < 0)) throw new Error(`can't read days "${chunk}" in "${part}"`);
      if (b === undefined) days.add(a);
      else for (let i = a; ; i = (i + 1) % 7) { days.add(i); if (i === b) break; }
    }
    return { days, time };
  });
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const asDate = (v: unknown) => (v instanceof Date ? iso(v) : String(v).trim());

function expand(dates: string, times: string | undefined, except: string[]): { runStart: string; runEnd: string; starts: string[] } {
  const m = dates.match(/^(\d{4}-\d{2}-\d{2})(?:\s*(?:to|-|–)\s*(\d{4}-\d{2}-\d{2}))?$/);
  if (!m) throw new Error(`can't read dates "${dates}" (expected "2027-01-10" or "2027-01-10 to 2027-03-28")`);
  const runStart = m[1], runEnd = m[2] ?? m[1];
  for (const d of [runStart, runEnd]) if (iso(new Date(d + "T12:00:00Z")) !== d || isNaN(Date.parse(d))) throw new Error(`"${d}" is not a real date`);
  if (runEnd < runStart) throw new Error(`end date ${runEnd} is before start date ${runStart}`);
  if (!times) return { runStart, runEnd, starts: [] };
  const rules = parseTimes(times); const skip = new Set(except);
  const starts: string[] = [];
  for (let d = new Date(runStart + "T12:00:00Z"); iso(d) <= runEnd; d.setUTCDate(d.getUTCDate() + 1)) {
    const day = iso(d); if (skip.has(day)) continue;
    for (const r of rules) if (r.days.has(d.getUTCDay())) starts.push(londonIso(day, r.time));
  }
  return { runStart, runEnd, starts };
}

export async function loadManual(): Promise<{ events: Event[]; errors: string[] }> {
  const dir = new URL("../data/manual/", import.meta.url);
  let files: string[] = [];
  try { files = (await readdir(dir)).filter((f) => /\.ya?ml$/.test(f) && !f.startsWith("_")); } catch { return { events: [], errors: [] }; }
  const events: Event[] = []; const errors: string[] = [];
  for (const f of files) {
    let doc: any;
    try { doc = parse(await readFile(new URL(f, dir), "utf8")); } catch (e: any) { errors.push(`${f}: not valid YAML — ${e.message.split("\n")[0]}`); continue; }
    const venueId = doc?.venue; const venue = VENUES.find((v) => v.id === venueId);
    if (!venue) { errors.push(`${f}: unknown venue "${venueId}"`); continue; }
    for (const [i, x] of (doc.events ?? []).entries()) {
      const where = `${f} #${i + 1} (${x?.title ?? "no title"})`;
      try {
        const genre = Genre.parse(x.genre ?? venue.genres[0]);
        const extra = [].concat(x.extra ?? []).map((s: any) => String(s).trim());
        const { runStart, runEnd, starts } = expand(asDate(x.dates), x.times, [].concat(x.except ?? []).map(asDate));
        const extraStarts = extra.map((s: string) => {
          const [d, t] = s.split(/\s+/);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(d ?? "") || !/^\d{1,2}:\d{2}$/.test(t ?? "")) throw new Error(`can't read extra "${s}" (expected "2027-03-29 14:00")`);
          return londonIso(d, t.padStart(5, "0"));
        });
        const all = [...starts, ...extraStarts].sort();
        const raw = finalise({
          id: makeId(venueId, x.id ?? x.title), venueId, title: String(x.title), genre,
          subtitle: x.subtitle, space: x.space, company: x.company,
          people: [].concat(x.people ?? []).map(String), description: x.description ? String(x.description).trim() : "",
          image: x.image, url: x.url ?? venue.whatsOn,
          performances: all.map((start) => ({ start })),
          runStart: [runStart, ...all.map((s) => s.slice(0, 10))].sort()[0],
          runEnd: [runEnd, ...all.map((s) => s.slice(0, 10))].sort().at(-1)!, ...parsePrice(x.price), durationMins: x.duration ? Number(x.duration) : undefined,
          tags: [].concat(x.tags ?? []).map(String),
        });
        if (!raw) continue; // already finished
        const ok = Event.safeParse(raw);
        if (ok.success) events.push(ok.data); else errors.push(`${where}: ${ok.error.issues.map((q) => q.path.join(".") + " " + q.message).join("; ")}`);
      } catch (e: any) { errors.push(`${where}: ${e.message}`); }
    }
  }
  return { events, errors };
}
