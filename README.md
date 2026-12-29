# Curtain Up London

Tonight's theatre, opera, ballet, classical music and contemporary dance at London's major venues, on one page. Every event links to the venue's own page for booking. Personal, non-commercial.

## Run it

```bash
npm install && (cd web && npm install)
npm run scrape        # pull listings from venue sites → data/events.json
npm run site          # dev server at http://localhost:3000
# or: npm run update  # scrape + static build to web/out/
```

`npm run scrape roh barbican` refreshes selected venues only. A venue that fails keeps its previous listings.

## How it works

- `scrapers/venues.ts`: the venue list (with What's On links and a `notCovered` flag).
- `scrapers/venues/<id>.ts`: one scraper per venue, returning events in the format defined in `scrapers/schema.ts`.
- `scrapers/run.ts`:
  - runs the scrapers
  - validates every event
  - drops out-of-scope shows (film-music, tribute and student shows)
  - writes `data/events.json` and `data/report.json`
- `web/`: Next.js static site, with filtering in the browser.

## Etiquette

The scrapers identify themselves honestly, obey robots.txt rules and crawl-delays, cache pages for 6 hours, and never work around a site that blocks automated access. Blocked venues are shown with a direct link to their What's On page instead.

Not covered automatically yet (their sites block automated requests): National Theatre, Southbank Centre, Wigmore Hall, Royal Albert Hall, Kings Place, Young Vic, Donmar Warehouse, Royal Court, The Place.

## Notes for a cloud container

Node's `fetch` uses the HTTPS proxy only when `NODE_USE_ENV_PROXY=1` is set, and `npm run scrape` sets it. On a normal home connection it does nothing.

## Venues that block automated reading

Two ways to add them by hand:

- **Type them in:** add `data/manual/<venue>.yaml`, starting from `data/manual/_template.yaml`. A line like `times: Mon-Sat 19:30; Sat 14:00` generates every performance. Good for theatre runs.
- **Save their page:** save the venue's What's On page from your browser into `inbox/<venue>/` (see `inbox/README.md`). Good for concert halls with many one-off events. Each venue needs a small reader in `scrapers/saved/<venue>.ts`, written once from a first saved page.
