/**
 * Downloads each event's cover image once, resizes to 720px-wide WebP, and stores it in web/public/covers/.
 * Writes data/covers.json: { [remoteUrl]: "/covers/<hash>.webp" }. Images that fail are simply skipped
 * (the site falls back to the remote URL, then to the gradient).
 *   npx tsx scrapers/covers.ts
 */
import { readFile, writeFile, mkdir, access } from "node:fs/promises";
import { createHash } from "node:crypto";
import pLimit from "p-limit";
import sharp from "sharp";

const UA = "CurtainUpLondon/0.1 (personal non-commercial London arts listings; links back to venue pages)";
const root = new URL("../", import.meta.url);
const outDir = new URL("web/public/covers/", root);
const mapFile = new URL("data/covers.json", root);

const { events } = JSON.parse(await readFile(new URL("data/events.json", root), "utf8"));
let map: Record<string, string> = {};
try { map = JSON.parse(await readFile(mapFile, "utf8")); } catch {}
await mkdir(outDir, { recursive: true });

const urls = [...new Set<string>(events.map((e: any) => e.image).filter(Boolean))];
const limit = pLimit(4);
let made = 0, kept = 0, failed = 0;
await Promise.all(urls.map((url) => limit(async () => {
  const name = createHash("sha1").update(url).digest("hex").slice(0, 16) + ".webp";
  const file = new URL(name, outDir);
  try { await access(file); map[url] = `/covers/${name}`; kept++; return; } catch {}
  try {
    const res = await fetch(url, { headers: { "user-agent": UA, accept: "image/*" }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const type = res.headers.get("content-type") ?? "";
    if (!type.startsWith("image/")) throw new Error(`not an image (${type})`);
    const buf = Buffer.from(await res.arrayBuffer());
    await sharp(buf).rotate().resize({ width: 720, height: 540, fit: "cover", position: "attention", withoutEnlargement: true }).webp({ quality: 72 }).toFile(file.pathname);
    map[url] = `/covers/${name}`; made++;
  } catch (e: any) {
    failed++; console.warn(`cover failed: ${url} — ${e.message}`);
  }
})));
// drop entries for images no longer used
for (const k of Object.keys(map)) if (!urls.includes(k)) delete map[k];
await writeFile(mapFile, JSON.stringify(map, null, 1));
console.log(`covers: ${made} new, ${kept} cached, ${failed} failed (${urls.length} total)`);
