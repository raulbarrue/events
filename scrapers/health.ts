/** Exit non-zero and print a summary if any venue failed or returned 0 events in the last run (data/report.json). */
import { readFile, writeFile } from "node:fs/promises";
const { report } = JSON.parse(await readFile(new URL("../data/report.json", import.meta.url), "utf8"));
const bad = Object.entries<any>(report).filter(([k, v]) => !v.ok || (!v.events && k !== "manual"));
const lines = bad.map(([k, v]) => `- **${k}**: ${v.ok ? "0 events" : v.error ?? (v.invalidSamples ?? []).join("; ")}`);
await writeFile(new URL("../data/health.md", import.meta.url), bad.length
  ? `These venue scrapers need attention (the site keeps their previous listings meanwhile):\n\n${lines.join("\n")}\n`
  : "All venue scrapers OK.\n");
console.log(bad.length ? lines.join("\n") : "all venues OK");
process.exit(bad.length ? 1 : 0);
