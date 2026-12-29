// Usage: npx tsx try-saved.mts <venueId>   — runs only that venue's saved-page reader and prints a summary
import { loadSaved } from "./saved.js";
const only = process.argv[2];
const r = await loadSaved();
for (const [k, v] of Object.entries(r.report)) if (!only || k === `saved:${only}`) console.log(k, v);
const ev = r.events.filter((e) => !only || e.venueId === only);
for (const e of ev) console.log(`${e.genre.padEnd(9)} ${e.runStart}→${e.runEnd} perfs:${String(e.performances.length).padStart(3)} ${e.performances[0]?.start.slice(11,16) ?? "     "} ${e.datesApproximate ? "TBA " : ""}| ${e.title.slice(0,60)} | ${e.space ?? ""} | ${e.url}`);
console.log(ev.length, "events");
