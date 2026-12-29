// Usage: serve out/ (default http://localhost:4174, override with BASE), then `node scripts/screenshots.cjs`.
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const out = path.join(__dirname, "../../docs/screenshots");
const base = process.env.BASE || "http://localhost:4174";

(async () => {
  const browser = await chromium.launch();
  const problems = [];
  const data = await (await fetch(`${base}/data/events.json`)).json();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
  const ahead = (e) => e.performances.filter((p) => p.start.slice(0, 10) >= today).length;
  // For the event shot: a handful of performances starting soon, ideally with a description and people.
  const first = (e) => e.performances.map((p) => p.start.slice(0, 10)).filter((d) => d >= today).sort()[0];
  const score = (e) => Number(!!e.description) + Number(e.people.length > 0) + Number(!!e.durationMins);
  const pick = data.events
    .filter((e) => ahead(e) >= 4 && ahead(e) <= 20 && !e.datesApproximate)
    .sort((a, b) => score(b) - score(a) || first(a).localeCompare(first(b)))[0] || data.events[0];
  const long = [...data.events].sort((a, b) => b.title.length - a.title.length)[0];
  const vague = data.events.find((e) => e.datesApproximate);

  const open = async (opts, { images = false } = {}) => {
    const ctx = await browser.newContext(opts);
    // Venue CDNs are unreachable from the build machine: fail external requests at once.
    await ctx.route((u) => !u.href.startsWith(base), (r) =>
      images ? r.fulfill({ contentType: "image/svg+xml", body: "<svg xmlns='http://www.w3.org/2000/svg' width='160' height='90'><rect width='160' height='90' fill='#357'/></svg>" }) : r.abort());
    const page = await ctx.newPage();
    page.on("pageerror", (e) => problems.push(`${page.url()}: ${e.message}`));
    return { ctx, page };
  };
  const go = async (page, url) => { await page.goto(base + url, { waitUntil: "networkidle" }); await page.waitForTimeout(400); };
  const mobile = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

  for (const [name, opts] of [["mobile", mobile], ["desktop", { viewport: { width: 1280, height: 800 } }]]) {
    const { ctx, page } = await open(opts);
    const shot = async (file, url, full = false) => {
      if (url) await go(page, url);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 0) problems.push(`${name} ${file}: horizontal overflow ${overflow}px`);
      await page.screenshot({ path: `${out}/${name}-${file}.png`, fullPage: full });
    };
    await shot("home", "/");
    await shot("home-full", null, true);
    await shot("home-opera", "/?g=opera");
    await page.getByRole("button", { name: /^Filters/ }).click();
    await shot("filters");
    await page.keyboard.press("Escape");
    await go(page, "/?d=weekend&g=classical");
    await shot("home-classical", null);
    await go(page, "/");
    const tba = page.locator("details summary");
    if (await tba.count()) { await tba.click(); await page.waitForTimeout(300); await tba.scrollIntoViewIfNeeded(); await shot("home-tba"); }
    if (vague) await shot("event-tba", `/event/${vague.id}/`);
    await shot("event-long-title", `/event/${long.id}/`);
    await shot("event", `/event/${pick.id}/`);
    await shot("event-full", null, true);
    await page.getByRole("button", { name: "Add to calendar", exact: true }).click();
    await shot("calendar");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /\.ics/ }).click()]);
    const ics = fs.readFileSync(await dl.path(), "utf8");
    if (!ics.startsWith("BEGIN:VCALENDAR") || !ics.includes("DTSTART;TZID=Europe/London:")) problems.push("bad ics");
    await shot("saved-empty", "/saved/");
    await page.evaluate((ids) => localStorage.setItem("cul.saved", JSON.stringify(ids)), [pick.id, long.id, data.events[0].id]);
    await shot("saved", "/saved/");
    await shot("venues", "/venues/");
    await shot("venue", "/venue/barbican/");
    await shot("venue-not-covered", "/venue/southbank/");
    await ctx.close();
  }

  const share = await open({ ...mobile, deviceScaleFactor: 2 });
  for (const [file, url] of [["home", "/"], ["event", `/event/${pick.id}/`], ["venues", "/venues/"]]) {
    await go(share.page, url);
    await share.page.screenshot({ path: `${out}/share-mobile-${file}.png` });
  }
  await share.ctx.close();

  const dark = await open({ ...mobile, colorScheme: "dark" });
  await go(dark.page, "/");
  await dark.page.screenshot({ path: `${out}/mobile-home-dark.png` });
  await dark.ctx.close();

  // Images: a loadable one must stay, a failing one must be replaced by the gradient.
  for (const images of [true, false]) {
    const t = await open(mobile, { images });
    await go(t.page, "/venue/barbican/");
    for (let y = 0; y < 40; y++) { await t.page.mouse.wheel(0, 800); await t.page.evaluate(() => window.scrollBy(0, 800)); await t.page.waitForTimeout(60); }
    await t.page.waitForTimeout(800);
    const r = await t.page.evaluate(() => ({ cards: document.querySelectorAll("article").length, imgs: [...document.querySelectorAll("article img")].map((i) => i.naturalWidth) }));
    console.log(`images ${images ? "load" : "fail"}: ${r.cards} cards, ${r.imgs.length} <img>, ${r.imgs.filter((w) => w === 0).length} unloaded`);
    if (images ? r.imgs.length !== r.cards : r.imgs.length !== 0) problems.push(`image ${images ? "kept" : "fallback"} check failed`);
    await t.ctx.close();
  }
  await browser.close();
  console.log("event used:", pick.id, "| longest title:", long.id);
  console.log(problems.length ? problems.join("\n") : "no problems");
})();
