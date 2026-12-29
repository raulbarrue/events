// Usage: serve out/ on :4173, then `node scripts/screenshots.cjs` (needs Playwright).
const { chromium } = require("playwright");
const path = require("path");
const out = path.join(__dirname, "../../docs/screenshots");
const base = process.env.BASE || "http://localhost:4173";

(async () => {
  const browser = await chromium.launch();
  const problems = [];
  const data = await (await fetch(`${base}/data/events.json`)).json();
  const pick = data.events.find((e) => e.id === "roh--la-boheme") ||
    data.events.find((e) => e.performances.length > 2 && e.image) || data.events[0];
  for (const [name, viewport] of [["mobile", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 800 }]]) {
    const ctx = await browser.newContext({ viewport, isMobile: name === "mobile", hasTouch: name === "mobile" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => problems.push(`${name} ${page.url()}: ${e.message}`));
    page.on("console", (m) => m.type() === "error" && problems.push(`${name} console: ${m.text()}`));
    const shot = async (file, url, full = false) => {
      if (url) await page.goto(base + url, { waitUntil: "networkidle" });
      await page.waitForTimeout(400);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 0) problems.push(`${name} ${file}: horizontal overflow ${overflow}px`);
      await page.screenshot({ path: `${out}/${name}-${file}.png`, fullPage: full });
    };
    await shot("home", "/");
    await shot("home-full", null, true);
    await shot("home-opera", "/?g=opera");
    await page.goto(base + "/", { waitUntil: "networkidle" });
    const tba = page.locator("details summary");
    if (await tba.count()) { await tba.click(); await page.waitForTimeout(300); await tba.scrollIntoViewIfNeeded(); await shot("home-tba"); }
    const vague = data.events.find((e) => e.datesApproximate);
    if (vague) await shot("event-tba", `/event/${vague.id}/`);
    await page.goto(base + "/?g=opera", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /^Filters/ }).click();
    await shot("filters");
    await page.keyboard.press("Escape");
    await shot("event", `/event/${pick.id}/`);
    await shot("event-full", null, true);
    await page.getByRole("button", { name: "Add to calendar", exact: true }).click();
    await shot("calendar");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /\.ics/ }).click()]);
    const ics = require("fs").readFileSync(await dl.path(), "utf8");
    if (!ics.startsWith("BEGIN:VCALENDAR") || !ics.includes("DTSTART;TZID=Europe/London:")) problems.push("bad ics");
    console.log(name, "ics ok:", dl.suggestedFilename());
    await shot("saved-empty", "/saved/");
    await page.evaluate((ids) => localStorage.setItem("cul.saved", JSON.stringify(ids)), data.events.slice(0, 3).map((e) => e.id));
    await shot("saved", "/saved/");
    await shot("venues", "/venues/");
    await shot("venue", "/venue/roh/");
    await ctx.close();
  }
  const dark = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  const p = await dark.newPage();
  await p.goto(base + "/", { waitUntil: "networkidle" });
  await p.screenshot({ path: `${out}/mobile-home-dark.png` });
  await browser.close();
  console.log(problems.length ? problems.join("\n") : "no problems");
})();
