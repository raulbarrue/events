# Website brief — working name "Curtain Up London"

Problem: to see what's on tonight you have to check the Royal Opera House, Sadler's Wells, Southbank and others one by one. This site puts every major venue on one calm, visual page.
Audience: Londoners who go to theatre, opera, ballet, classical concerts and dance, mostly checking **on their phone**, often on the day.
Principles: **modern, calm, quickly understandable, visual, not crowded.** Answer "what's on tonight?" in under 3 seconds. Every card shows the essentials and nothing more.

## Tech
- Next.js (App Router, TypeScript) in `web/`, Tailwind CSS, **static export** (`output: "export"`, `images.unoptimized: true`, `trailingSlash: true`). No server code, no API routes, no auth, no analytics, no monetisation.
- Data: `../data/events.json` (`{ generatedAt, events: Event[] }`) and venue list `../scrapers/venues.ts`. Types come from `../scrapers/schema.ts` (import the TS types; do not duplicate). At build, copy/import the data; filtering is client-side.
- Until real data lands, develop against `web/fixtures/sample-events.json` (~25 events across all 5 genres and ~10 venues, some with `performances`, some run-only, some with `bookingOpens` in the future). Use data/events.json if present and non-empty, else the fixture.
- All dates/times are shown in Europe/London time regardless of the device's timezone (`Intl.DateTimeFormat` with `timeZone: "Europe/London"`).
- `npm run build` must pass with zero type errors; `npx serve out` or `npm run dev` to view.

## Visual language
- Neutral warm off-white background (#FAF8F5), near-black text (#171717), one accent per genre used sparingly (pill + thin card edge):
  theatre `#B4233C` (crimson) · opera `#5B2A86` (aubergine) · ballet `#C45A8A` (rose) · classical `#A97813` (old gold) · dance `#0F7C7A` (teal).
- Typography: a serif display face for titles (e.g. "Fraunces" via next/font/google; if fonts can't be fetched at build, fall back to Georgia/serif) + system sans for UI. Generous spacing, 16px+ body on mobile.
- Dark mode via `prefers-color-scheme` (background #121212, cards #1C1C1C).
- Images: event `image` as a 4:3 or 16:9 cover, `object-cover`, lazy-loaded, rounded-xl. Fallback when missing: a tasteful gradient in the genre colour with the genre's name in small caps — never a broken image.
- Touch targets ≥ 44px. Mobile first (375px), then 2–3 column grid on desktop (max width ~1200px).

## Pages

### 1. Home `/` — "What's on"
Top to bottom:
1. **Header**: wordmark left; right: "Saved" (count badge) link. Slim.
2. **Day strip** (sticky under the header on scroll): horizontally scrollable chips — `Tonight`, `Tomorrow`, then the next 12 days as `Fri 3`, plus `This weekend` and a `📅` chip that opens a native `<input type="date">`. Default = Tonight. On "Tonight", events whose last performance today started >30 min ago drop out of the main list.
3. **Genre chips**: All · Theatre · Opera · Ballet · Classical · Dance (multi-select, coloured dot per genre).
4. **Filter button** → bottom sheet on mobile / side panel on desktop with: venue (multi, grouped Major / Independent), area, time of day (Matinee before 5pm / Evening), max price slider, "Only with times listed", search box (title, people, company). Show active-filter count on the button and a "Clear" link. Filter state lives in the URL query string (shareable, back-button safe).
5. **Results**: heading like "Tonight · 23 events". Sort by start time. Cards (see below). If some events are running that day but the venue doesn't list times, put them in a lower section "Also running today — check times on the venue site".
6. Empty state: friendly message + "See tomorrow" button.
7. Footer: "Listings are collected from venue websites, last updated {generatedAt}. Always check the venue before you travel." + link to `/venues`.

**Event card** (whole card links to the event page):
- Image (left square thumb ~96px on mobile; top cover on desktop).
- Genre pill (coloured) + optional tag like "Last chance" / "Premiere".
- **Title** (serif, 2 lines max), subtitle (1 line, muted).
- Venue short name · area.
- For the selected day: time(s) e.g. "19:30" or "14:00 · 19:30"; outside single-day mode: "Until 14 Feb" / "12 – 28 Mar".
- Price: "From £15" when known. Sold-out performances shown as struck-through time with "Sold out".
- Heart button (save to shortlist, localStorage) — does not navigate.

### 2. Event page `/event/[id]/`
- Back link (preserves filters), hero image, genre pill, title, subtitle, company.
- Key facts row (icons, wrap on mobile): venue + space (links to Google Maps search for the address), run dates, duration, price range.
- **Primary CTA**: "Book on {venue short} ↗" → `event.url`, new tab. Prominent, full width on mobile, sticky at the bottom of the viewport on mobile.
- **Secondary actions**:
  - "Add to calendar": choose a performance, then offer **Google Calendar** link + **Apple/Outlook (.ics download)**. ICS generated client-side: title, venue address as LOCATION, `event.url` in DESCRIPTION, DTSTART with TZID=Europe/London, duration = `durationMins` or 150 minutes, plus a VALARM 2 hours before.
  - "Remind me to book": if `bookingOpens` is in the future → an .ics/Google event at that moment called "Booking opens: {title}" with the URL. Otherwise offer quick picks (Tomorrow 9:00, This Friday 9:00, Pick date…) → .ics/Google reminder "Book: {title}" with the URL.
  - Save (heart) and Share (Web Share API, fallback copy link).
- Description, "People" list (people[] as chips), then **Performances** list grouped by month: weekday, date, time, status badge (Limited / Sold out); each row has a small calendar icon (add that performance). If none: "Dates: {runStart} – {runEnd}. See the venue site for times."
- "More at {venue}" — 3–4 other upcoming events at the same venue.

### 3. Saved `/saved/`
Shortlisted events (localStorage), with the next performance and the same calendar/reminder actions. Empty state explains the heart.

### 4. Venues `/venues/` and `/venue/[id]/`
Venue grid: name, area, genre dots, number of upcoming events. Venue page: address (Maps link), website link, upcoming events list (same cards, sorted by date).

## Quality bar
- Lighthouse-friendly: semantic HTML, alt text, focus states, `aria-pressed` on chips, works without hover.
- No layout shift on images (fixed aspect boxes).
- No external runtime requests except event images.
- Code tidy: `web/lib/` (dates, filters, ics, storage), `web/components/` (EventCard, DayStrip, GenreChips, FilterSheet, CalendarMenu, ReminderMenu, SaveButton…).
