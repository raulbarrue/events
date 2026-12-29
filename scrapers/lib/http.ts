import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import * as cheerio from "cheerio";

// Honest identification: a personal, non-commercial listings index. Do not impersonate a browser.
const UA_TOKEN = "CurtainUpLondon";
const UA = `${UA_TOKEN}/0.1 (personal non-commercial London arts listings; links back to venue pages)`;

// ---- robots.txt: respect Disallow rules for "*" and for our own token ----
const robotsCache = new Map<string, Promise<{ allow: string[]; disallow: string[]; delayMs: number }>>();
async function robotsFor(origin: string) {
  if (!robotsCache.has(origin)) robotsCache.set(origin, (async () => {
    const rules = { allow: [] as string[], disallow: [] as string[], delayMs: 0 };
    try {
      const res = await fetch(origin + "/robots.txt", { headers: { "user-agent": UA }, signal: AbortSignal.timeout(15_000) });
      if (!res.ok) return rules;
      const groups: { agents: string[]; lines: [string, string][] }[] = [];
      let cur: { agents: string[]; lines: [string, string][] } | null = null;
      for (const raw of (await res.text()).split(/\r?\n/)) {
        const line = raw.replace(/#.*/, "").trim(); if (!line) continue;
        const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/); if (!m) continue;
        const k = m[1].toLowerCase(), v = m[2].trim();
        if (k === "user-agent") { if (!cur || cur.lines.length) groups.push(cur = { agents: [], lines: [] }); cur.agents.push(v.toLowerCase()); }
        else if (cur && (k === "allow" || k === "disallow" || k === "crawl-delay")) cur.lines.push([k, v]);
      }
      const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && UA_TOKEN.toLowerCase().includes(a)));
      for (const g of mine.length ? mine : groups.filter((g) => g.agents.includes("*")))
        for (const [k, v] of g.lines) {
          if (k === "crawl-delay") rules.delayMs = Math.min(15, Number(v) || 0) * 1000;
          else if (v) (k === "allow" ? rules.allow : rules.disallow).push(v);
        }
    } catch {}
    return rules;
  })());
  return robotsCache.get(origin)!;
}
const toRe = (p: string) => new RegExp("^" + p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
// Serialise requests per origin and honour Crawl-delay (capped at 15s).
const nextSlot = new Map<string, Promise<void>>();
async function waitTurn(url: string) {
  const origin = new URL(url).origin; const { delayMs } = await robotsFor(origin);
  if (!delayMs) return;
  const prev = nextSlot.get(origin) ?? Promise.resolve();
  const mine: Promise<void> = prev.then(() => sleep(delayMs)).then(() => {});
  nextSlot.set(origin, mine);
  await prev;
}

/** Bot-challenge / interstitial pages served with HTTP 200. Treat as blocked; never cache. */
const CHALLENGE = /Pardon Our Interruption|_Incapsula_Resource|cf-chl-|Just a moment\.\.\.|Attention Required! \| Cloudflare|challenge-platform|px-captcha|DataDome/i;
export class BlockedError extends Error {}

export async function robotsAllowed(url: string): Promise<boolean> {
  const u = new URL(url); const path = u.pathname + u.search;
  const r = await robotsFor(u.origin);
  const best = (list: string[]) => Math.max(-1, ...list.filter((p) => toRe(p).test(path)).map((p) => p.length));
  return best(r.allow) >= best(r.disallow);
}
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
  if (!(await robotsAllowed(url))) throw new Error(`robots.txt disallows ${url}`);
  const retries = opts.retries ?? 2;
  let lastErr: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      await waitTurn(url);
      const res = await fetch(url, {
        headers: { "user-agent": UA, accept: "text/html,application/json;q=0.9,*/*;q=0.8", "accept-language": "en-GB,en;q=0.9", ...opts.headers },
        redirect: "follow",
        signal: AbortSignal.timeout(30_000),
      });
      if (res.status === 403 || res.status === 429) throw new BlockedError(`HTTP ${res.status} (blocked) for ${url}`);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      const body = await res.text();
      if (CHALLENGE.test(body.slice(0, 20000))) throw new BlockedError(`blocked by bot challenge at ${url}`);
      await mkdir(CACHE_DIR, { recursive: true });
      await writeFile(file, JSON.stringify({ t: Date.now(), url, body }));
      return body;
    } catch (e) {
      lastErr = e;
      if (e instanceof BlockedError) break; // don't hammer a site that said no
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
