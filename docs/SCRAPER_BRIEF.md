# Venue scraper brief

Goal: for each assigned venue, write `scrapers/venues/<venueId>.ts` that returns **every upcoming event** in our genres (theatre, opera, ballet, classical, contemporary dance) as `Event[]` matching `scrapers/schema.ts`.

## Contract
```ts
import type { Scraper, Event } from "../schema.js";
import { get, getJson, getDom, jsonLd } from "../lib/http.js";     // fetch with cache+retry
import { renderHtml, captureJson } from "../lib/browser.js";      // headless Chromium for bot-walled / JS sites
import { makeId, cleanText, londonIso, toLondonIso, parsePrice, parseUkDate, guessGenre, finalise } from "../lib/util.js";

const scraper: Scraper = { venueId: "roh", async scrape() { /* ... */ return events; } };
export default scraper;
```
Read `scrapers/schema.ts` and `scrapers/lib/*.ts` first — use the helpers, don't reinvent them.

## Rules (precision matters more than volume)
1. **Find the best source first.** In order of preference: a JSON API the site's own pages call (use `captureJson` to discover XHR endpoints), JSON-LD (`jsonLd($)` – look for `Event`/`TheaterEvent`/`MusicEvent`), `__NEXT_DATA__` / embedded JSON, sitemaps, then HTML parsing. `renderHtml` is only for pages that load normally but build their listings with JavaScript. **Never work around a site that blocks automated requests** (403 bot walls, challenges): if a site refuses plain requests, skip it and report it as blocked.
2. **Only allowed hosts work.** The venue's own domain is allowed. Other hosts (third-party ticketing APIs, etc.) may be blocked by the network proxy — if a crucial source is on another host, note the exact hostname in your final report rather than working around it. Image URLs on CDNs are fine (we only store the URL).
3. **Performances:** fill `performances[]` with real dated times when the source exposes them (event detail pages or calendar endpoints often do). `start` must be ISO with London offset — use `londonIso(date, "19:30")` or `toLondonIso(utcString)`. Never invent times. If only a run range is available, leave `performances` empty and set `runStart`/`runEnd`.
4. **Genre:** one of the five. Use venue knowledge (e.g. ROH: Royal Ballet → ballet, Royal Opera → opera). `guessGenre` is a fallback only.
4b. If the venue only gives a vague window ("Spring 2027", "March 2027"), set `datesApproximate: true` with a best-guess runStart/runEnd.
5. **Exclude** out-of-scope items: tours, talks, workshops, classes, exhibitions, cinema/film screenings, comedy, pop/rock/jazz/folk/world gigs, family craft activities, gift vouchers, members' events, backstage tours, festivals pages that are just landing pages, podcasts, streams. At mixed venues (Barbican, Southbank, Royal Albert Hall, Kings Place, Wilton's) be strict — classical/opera/dance/theatre only. If unsure, leave it out.
6. **One Event per production/concert**, not per performance. Stable `id = makeId(venueId, <slug from the venue's URL path>)`.
7. `description`: 1–3 sentences of the venue's own blurb via `cleanText(..., 500)`. `subtitle`: composer / company / short strapline. `people`: key names (composer, choreographer, director, conductor, soloists), max 8.
8. `url` must be the event's real page on the venue site (absolute URL).
9. Set `priceMin/priceMax` (GBP) when shown. `tags` from this vocabulary only: `family`, `premiere`, `new-production`, `free`, `relaxed`, `captioned`, `audio-described`, `last-chance`, `matinee`, `late-night`, `short`.
10. Run everything through `finalise()` (drops past events, fills run dates) and filter nulls.
11. Be polite: limit concurrency to ~4 requests at a time (`p-limit` is installed), cap detail-page fetches at ~150 per venue.
12. Budget: a scraper should finish in under ~3 minutes.

## Testing
```
npx tsx scrapers/run.ts <venueId> --print
```
**Always use `--print`** (other agents run in parallel; only the coordinator writes `data/events.json`). Check: event count is plausible vs the venue's What's On page, 0 invalid, dates/times correct (spot-check 3 events against the live page), no out-of-scope items, descriptions readable.

## Final report (keep it short)
Per venue: source used, event count, how many have performances, known gaps, any blocked host. Do not paste event data.
