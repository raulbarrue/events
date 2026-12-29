// Copies ../data/events.json (or the sample fixture) to public/data/events.json.
// USE_FIXTURE=1 forces the sample data.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const real = at("../../data/events.json");

let data = null;
if (!process.env.USE_FIXTURE && existsSync(real)) {
  try {
    const parsed = JSON.parse(readFileSync(real, "utf8"));
    if (parsed.events?.length) data = parsed;
  } catch (e) {
    console.warn(`data/events.json unreadable (${e.message}); using sample data`);
  }
}
const sample = !data;
if (sample) {
  await import("./make-fixture.mjs");
  data = JSON.parse(readFileSync(at("../fixtures/sample-events.json"), "utf8"));
}

// Locally stored, resized covers (made by scrapers/covers.ts) replace remote image URLs.
let covers = {};
try { if (!sample) covers = JSON.parse(readFileSync(at("../../data/covers.json"), "utf8")); } catch {}

// Drop anything the UI cannot safely render.
const seen = new Set();
const events = data.events.filter((e) => {
  const ok = e && /^[a-z0-9-]+--[a-z0-9-]+$/.test(e.id) && !seen.has(e.id) && e.title && e.venueId &&
    e.genre && /^https?:\/\//.test(e.url) && e.runStart && e.runEnd;
  if (ok) seen.add(e.id);
  return ok;
}).map((e) => ({ ...e, image: (e.image && covers[e.image]) || e.image, people: e.people ?? [], performances: e.performances ?? [], tags: e.tags ?? [], description: e.description ?? "" }));

mkdirSync(at("../public/data"), { recursive: true });
writeFileSync(at("../public/data/events.json"), JSON.stringify({ generatedAt: data.generatedAt, sample, events }));
console.log(`data: ${events.length} events (${sample ? "SAMPLE fixture" : "data/events.json"}), ${data.events.length - events.length} dropped`);
