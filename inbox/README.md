# Saved pages inbox

For venues whose websites block automated reading, save their What's On pages yourself and put them here.

1. In a browser on a computer, open the venue's What's On page and scroll to the bottom so everything loads (click "Load more" if there is one).
2. Save it: **File → Save Page As… → "Webpage, Complete"** (Chrome/Edge/Firefox). This saves the page as you see it, including anything loaded by scrolling. It also makes a folder of images; only the `.html` file is needed. ("HTML only" leaves out listings that load as you scroll.)
3. Name the file after the venue, e.g. `wigmore-hall.html` (several pages: `wigmore-hall-1.html`, `wigmore-hall-2.html`), and upload it into this `inbox` folder. On GitHub: open `inbox` → **Add file → Upload files**.
4. The next daily refresh picks it up. Re-save about once a month, or when a new season is announced.

Venue names to start the file with: `national-theatre`, `southbank`, `wigmore-hall`, `royal-albert-hall`, `kings-place`, `young-vic`, `donmar`, `royal-court`, `the-place`.

Each venue needs a small reader (`scrapers/saved/<venue>.ts`) written once, after its first saved page arrives.
Delete old files when you add new ones. Past events drop off automatically.
