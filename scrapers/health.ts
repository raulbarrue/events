/**
 * After a refresh: list anything that needs the owner's attention, write data/health.md, exit 1 if there is something.
 *  - a venue scraper failed or returned 0 events (usually a site redesign)
 *  - a hand-saved venue page (inbox/) is running out: no listings more than RESAVE_DAYS ahead → time to re-save it
 */
import { readFile, writeFile } from "node:fs/promises";
import { VENUES } from "./venues.js";

const RESAVE_DAYS = 42;
const root = new URL("../", import.meta.url);
const { report } = JSON.parse(await readFile(new URL("data/report.json", root), "utf8"));
const { events } = JSON.parse(await readFile(new URL("data/events.json", root), "utf8"));

const broken = Object.entries<any>(report).filter(([k, v]) => !v.ok || (!v.events && k !== "manual" && !k.startsWith("saved:")));
const brokenLines = broken.map(([k, v]) => `- **${k}**: ${v.ok ? "0 events" : v.error ?? (v.invalidSamples ?? []).join("; ")}`);

const day = (d: Date) => d.toISOString().slice(0, 10);
const horizon = day(new Date(Date.now() + RESAVE_DAYS * 86400_000));
const resave: string[] = [];
for (const [k, v] of Object.entries<any>(report)) {
  if (!k.startsWith("saved:") || !v.ok) continue;
  const id = k.slice(6);
  const lastDate = events.filter((e: any) => e.venueId === id && !e.datesApproximate)
    .map((e: any) => e.runEnd).sort().at(-1);
  if (!lastDate || lastDate < horizon) {
    const venue = VENUES.find((x) => x.id === id);
    resave.push(`- **${venue?.name ?? id}**: listings ${lastDate ? `run out on ${lastDate}` : "have run out"} (page saved ${v.newestFile}). Re-save ${venue?.whatsOn ?? "their What's On page"} as \`inbox/${id}.html\`.`);
  }
}

const parts: string[] = [];
if (brokenLines.length) parts.push(`**Scrapers that need fixing** (the site keeps their previous listings meanwhile):\n\n${brokenLines.join("\n")}`);
if (resave.length) parts.push(`**Time to re-save these pages** (they have nothing listed beyond the next ${RESAVE_DAYS / 7} weeks, so a new season has probably been announced):\n\n${resave.join("\n")}`);
await writeFile(new URL("data/health.md", root), parts.length ? parts.join("\n\n") + "\n" : "All venues OK.\n");
console.log(parts.length ? parts.join("\n\n") : "all venues OK");
process.exit(parts.length ? 1 : 0);
