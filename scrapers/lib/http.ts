import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import * as cheerio from "cheerio";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const CACHE_DIR = new URL("../../.cache/http/", import.meta.url);
const CACHE_TTL_MS = Number(process.env.SCRAPE_CACHE_TTL_MS ?? 6 * 3600_000);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Polite GET with retry + on-disk cache (6h). Set SCRAPE_NO_CACHE=1 to bypass. */
export async function get(url: string, opts: { headers?: Record<string, string>; retries?: number } = {}): Promise<string> {
  const key = createHash("sha1").update(url + JSON.stringify(opts.headers ?? {})).digest("hex");
  const file = new URL(key, CACHE_DIR);
  if (!process.env.SCRAPE_NO_CACHE) {
    try {
      const raw = JSON.parse(await readFile(file, "utf8"));
      if (Date.now() - raw.t < CACHE_TTL_MS) return raw.body;
    } catch {}
  }
  const retries = opts.retries ?? 2;
  let lastErr: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { "user-agent": UA, accept: "text/html,application/json;q=0.9,*/*;q=0.8", "accept-language": "en-GB,en;q=0.9", ...opts.headers },
        redirect: "follow",
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      const body = await res.text();
      await mkdir(CACHE_DIR, { recursive: true });
      await writeFile(file, JSON.stringify({ t: Date.now(), url, body }));
      return body;
    } catch (e) {
      lastErr = e;
      if (i < retries) await sleep(800 * (i + 1));
    }
  }
  throw lastErr;
}

export async function getJson<T = any>(url: string, headers?: Record<string, string>): Promise<T> {
  return JSON.parse(await get(url, { headers: { accept: "application/json", ...headers } }));
}

export async function getDom(url: string) {
  return cheerio.load(await get(url));
}

/** Extract all schema.org JSON-LD objects from a page (flattens @graph and arrays). */
export function jsonLd($: cheerio.CheerioAPI): any[] {
  const out: any[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const v = JSON.parse($(el).text());
      const walk = (x: any) => {
        if (Array.isArray(x)) x.forEach(walk);
        else if (x && typeof x === "object") { out.push(x); if (x["@graph"]) walk(x["@graph"]); }
      };
      walk(v);
    } catch {}
  });
  return out;
}

export { sleep };
