// Headless Chromium for sites that block plain fetch (403/bot walls) or render client-side.
// Pre-installed: require('playwright') works; chromium.launch() needs no options.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

let browserP: Promise<any> | null = null;
function browser() {
  // Loaded only when a scraper actually needs a browser, so runs without Playwright installed still work.
  return (browserP ??= require("playwright").chromium.launch());
}

/** Load a page in a real browser and return final HTML. Optionally wait for a selector. */
export async function renderHtml(url: string, waitFor?: string, timeout = 45_000): Promise<string> {
  const ctx = await (await browser()).newContext({ locale: "en-GB", timezoneId: "Europe/London" });
  const page = await ctx.newPage();
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout });
    if (waitFor) await page.waitForSelector(waitFor, { timeout }).catch(() => {});
    else await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
    return await page.content();
  } finally {
    await ctx.close();
  }
}

/** Load a page and capture JSON responses whose URL matches `match` (for discovering XHR APIs). */
export async function captureJson(url: string, match: RegExp, timeout = 45_000): Promise<{ url: string; body: any }[]> {
  const ctx = await (await browser()).newContext({ locale: "en-GB", timezoneId: "Europe/London" });
  const page = await ctx.newPage();
  const out: { url: string; body: any }[] = [];
  page.on("response", async (r: any) => {
    if (!match.test(r.url())) return;
    try { out.push({ url: r.url(), body: await r.json() }); } catch {}
  });
  try {
    await page.goto(url, { waitUntil: "networkidle", timeout }).catch(() => {});
    return out;
  } finally {
    await ctx.close();
  }
}

export async function closeBrowser() {
  if (browserP) (await browserP).close();
  browserP = null;
}
