"use strict";
// Single-page preview of Curtain Up London. Logic ported from web/lib, markup from web/components.

/* ---------- dates (web/lib/dates.ts): Europe/London wall clock ---------- */
const TZ = "Europe/London";
const partsFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
function london(instant) {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(instant)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
const utcNoon = (day) => new Date(`${day}T12:00:00Z`);
const addDays = (day, n) => new Date(utcNoon(day).getTime() + n * 864e5).toISOString().slice(0, 10);
const weekday = (day) => utcNoon(day).getUTCDay();
const fmt = (opts) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...opts });
const F = { wd: fmt({ weekday: "short" }), dm: fmt({ day: "numeric", month: "short" }), dmy: fmt({ day: "numeric", month: "short", year: "numeric" }), month: fmt({ month: "long", year: "numeric" }) };
const fmtWeekday = (d) => F.wd.format(utcNoon(d));
const fmtDayMonth = (d) => F.dm.format(utcNoon(d));
const fmtDayMonthYear = (d) => F.dmy.format(utcNoon(d));
const fmtMonth = (d) => F.month.format(utcNoon(d));
const fmtShort = (d) => `${fmtWeekday(d)} ${fmtDayMonth(d)}`;
function fmtRun(start, end, today) {
  if (start === end) return fmtShort(start);
  if (start <= today) return `Until ${end.slice(0, 4) === today.slice(0, 4) ? fmtDayMonth(end) : fmtDayMonthYear(end)}`;
  if (start.slice(0, 7) === end.slice(0, 7)) return `${Number(start.slice(8))} – ${fmtDayMonth(end)}`;
  return `${fmtDayMonth(start)} – ${fmtDayMonth(end)}`;
}
function weekendDays(today) {
  const wd = weekday(today);
  if (wd === 0) return [today];
  const sat = addDays(today, 6 - wd);
  return [sat, addDays(sat, 1)];
}
const nextFriday = (today) => addDays(today, ((5 - weekday(today) + 7) % 7) || 7);

/* ---------- filters (web/lib/filters.ts) ---------- */
const PRICE_CEILING = 100;
const GENRES = ["theatre", "opera", "ballet", "classical", "dance"];
const GENRE_LABEL = { theatre: "Theatre", opera: "Opera", ballet: "Ballet", classical: "Classical", dance: "Dance" };
let DATA = null;
let VENUES = [];
let venueById = new Map();
const getVenue = (id) => venueById.get(id) || { id, name: id, short: id, area: "London", address: "London", url: "", genres: [], tier: "major", whatsOn: "" };
const mapsUrl = (v) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${v.name}, ${v.address}`)}`;

const sheetCount = (f) => f.venues.length + f.areas.length + Number(!!f.time) + Number(f.maxPrice !== null) + Number(f.timedOnly) + Number(!!f.q.trim());
function selectedDays(day, today) {
  if (day === "tonight") return [today];
  if (day === "tomorrow") return [addDays(today, 1)];
  if (day === "weekend") return weekendDays(today);
  return [day];
}
const plain = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
function matches(e, f) {
  const v = getVenue(e.venueId);
  if (f.genres.length && !f.genres.includes(e.genre)) return false;
  if (f.venues.length && !f.venues.includes(e.venueId)) return false;
  if (f.areas.length && !f.areas.includes(v.area)) return false;
  if (f.maxPrice !== null && e.priceMin !== undefined && e.priceMin > f.maxPrice) return false;
  if (f.q.trim()) {
    const hay = plain([e.title, e.subtitle, e.company, v.name, ...e.people].filter(Boolean).join(" "));
    if (!plain(f.q).split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  return true;
}
const slotCache = new WeakMap();
function slotsOf(e) {
  if (!slotCache.has(e)) slotCache.set(e, e.performances.map((p) => london(p.start)).sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time)));
  return slotCache.get(e);
}
function results(events, f, now) {
  const today = london(now).day;
  const days = selectedDays(f.day, today);
  const c = london(new Date(now.getTime() - 30 * 60000));
  const cutoff = c.day + c.time;
  const timed = [], untimed = [], tba = [];
  for (const event of events) {
    if (!matches(event, f)) continue;
    if (event.datesApproximate) {
      if (!f.timedOnly && !f.time && event.runEnd >= today) tba.push(event);
      continue;
    }
    if (event.performances.length === 0) {
      if (!f.timedOnly && !f.time && days.some((d) => d >= event.runStart && d <= event.runEnd)) untimed.push(event);
      continue;
    }
    const slots = slotsOf(event).filter((s) => days.includes(s.day) && s.day + s.time >= cutoff && (!f.time || (f.time === "matinee" ? s.time < "17:00" : s.time >= "17:00")));
    if (slots.length) timed.push({ event, slots });
  }
  const key = (l) => l.slots[0].day + l.slots[0].time;
  timed.sort((a, b) => key(a).localeCompare(key(b)) || a.event.title.localeCompare(b.event.title));
  untimed.sort((a, b) => a.runEnd.localeCompare(b.runEnd) || a.title.localeCompare(b.title));
  tba.sort((a, b) => a.runStart.localeCompare(b.runStart) || a.title.localeCompare(b.title));
  return { timed, untimed, tba };
}
function upcoming(events, today) {
  const next = (e) => (slotsOf(e).find((s) => s.day >= today) || {}).day || (e.runStart > today ? e.runStart : today);
  return events.filter((e) => e.runEnd >= today).map((e) => ({ e, k: next(e) }))
    .sort((a, b) => a.k.localeCompare(b.k) || a.e.title.localeCompare(b.e.title)).map((x) => x.e);
}
const runLabel = (e, today) => (e.datesApproximate ? `Dates TBA · ${fmtMonth(e.runStart)}` : fmtRun(e.runStart, e.runEnd, today));
const gbp = (n) => `£${Number.isInteger(n) ? n : n.toFixed(2)}`;
function priceLabel(e) {
  if (e.priceMin === undefined) return "";
  if (e.priceMin === 0) return e.priceMax ? `Free – ${gbp(e.priceMax)}` : "Free";
  return `From ${gbp(e.priceMin)}`;
}
function priceRange(e) {
  if (e.priceMin === undefined) return "See venue for prices";
  if (e.priceMax !== undefined && e.priceMax > e.priceMin) return `${e.priceMin === 0 ? "Free" : gbp(e.priceMin)} – ${gbp(e.priceMax)}`;
  if (e.priceMin === 0) return "Free";
  return e.priceMax === undefined ? `From ${gbp(e.priceMin)}` : gbp(e.priceMin);
}
function highlightTag(e, today) {
  if (!e.datesApproximate && e.runEnd >= today && e.runEnd <= addDays(today, 7) && e.runStart < addDays(e.runEnd, -7)) return "Last chance";
  if (e.tags.includes("premiere")) return "Premiere";
  if (e.tags.includes("free")) return "Free";
  if (e.tags.includes("family")) return "Family";
  return null;
}

/* ---------- Google Calendar (web/lib/ics.ts, calendar-entries.ts) ---------- */
const DEFAULT_DURATION = 150;
const stamp = (w) => `${w.day.replaceAll("-", "")}T${w.time.replace(":", "")}00`;
function endOf(start, mins) {
  const d = new Date(Date.parse(`${start.day}T${start.time}:00Z`) + mins * 60000).toISOString();
  return { day: d.slice(0, 10), time: d.slice(11, 16) };
}
function wallFromIso(iso) {
  if (/([+-]\d{2}:\d{2}|Z)$/.test(iso)) return london(iso);
  const [day, time] = iso.split("T");
  return { day, time: time ? time.slice(0, 5) : "09:00" };
}
function googleUrl(e) {
  const p = new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: `${stamp(e.start)}/${stamp(endOf(e.start, e.durationMins))}`, ctz: TZ, details: e.description || "", location: e.location || "" });
  return `https://calendar.google.com/calendar/render?${p}`;
}
function performanceEntry(e, at) {
  const v = getVenue(e.venueId);
  return { title: e.title, start: at, durationMins: e.durationMins || DEFAULT_DURATION, location: `${v.name}, ${v.address}`, description: `Details and booking: ${e.url}` };
}
const reminderEntry = (e, at, opening) => ({ title: `${opening ? "Booking opens" : "Book"}: ${e.title}`, start: at, durationMins: 30, description: `Book here: ${e.url}` });

/* ---------- saved events ---------- */
const KEY = "cul.saved";
let saved = [];
function readSaved() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "[]");
    saved = Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch { /* storage unavailable: keep in memory */ }
}
function writeSaved(ids) {
  saved = ids;
  try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* keep in memory */ }
  syncSaved();
}
const toggleSaved = (id) => writeSaved(saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id]);

/* ---------- markup helpers ---------- */
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const webUrl = (u) => (/^https?:\/\//i.test(u || "") ? esc(u) : "#");
const ext = (u) => `href="${webUrl(u)}" target="_blank" rel="noopener noreferrer"`;

const PATHS = {
  heart: '<path d="M12 20s-7.5-4.6-9-9.3C2 7.4 4.2 4.5 7.3 4.5c2 0 3.6 1.1 4.7 2.8 1.1-1.7 2.7-2.8 4.7-2.8 3.1 0 5.3 2.9 4.3 6.2-1.5 4.7-9 9.3-9 9.3z"/>',
  sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  calendarPlus: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M12 12.5v5M9.5 15h5"/>',
  bell: '<path d="M6 9a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9z"/><path d="M10 19a2 2 0 0 0 4 0"/>',
  link: '<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2"/><path d="M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2"/>',
  pin: '<path d="M12 21s7-6.1 7-11a7 7 0 0 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  ticket: '<path d="M3.5 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v2h17v-2a2 2 0 0 1 0-4 2 2 0 0 1 0-4V6h-17zM14 6v2M14 11v2M14 16v2"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  out: '<path d="M8 16 16 8M9 8h7v7"/>',
};
const icon = (name, { size = 20, cls = "" } = {}) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="${cls}">${PATHS[name]}</svg>`;

const chip = (action, value, label, pressed, cls = "chip") =>
  `<button type="button" class="${cls}" data-action="${action}" data-value="${esc(value)}" aria-pressed="${pressed}">${label}</button>`;
const pill = (g) => `<span class="pill g-${esc(g)}">${esc(GENRE_LABEL[g])}</span>`;

const hashOf = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const coverLabel = (genre) => `<span class="absolute inset-x-0 bottom-0 p-2 text-center font-display text-[13px] tracking-[0.14em] text-white/90 [font-variant:small-caps] sm:p-4 sm:text-left sm:text-lg">${esc((GENRE_LABEL[genre] || "").toLowerCase())}</span>`;
function cover(e, cls, eager, alt = "") {
  const h = hashOf(e.id);
  return `<div class="cover g-${esc(e.genre)} relative overflow-hidden ${cls}" data-genre="${esc(e.genre)}" style="--x:${15 + (h % 70)}%;--y:${-10 + ((h >> 8) % 50)}%">${
    e.image ? `<img src="${esc(e.image)}" alt="${esc(alt)}" loading="${eager ? "eager" : "lazy"}" decoding="async" class="absolute inset-0 size-full object-cover">` : coverLabel(e.genre)}</div>`;
}

function saveButton(e, { cls = "", label = false } = {}) {
  const on = saved.includes(e.id);
  const aria = label ? "" : ` aria-label="${esc(`${on ? "Remove from" : "Add to"} saved: ${e.title}`)}"`;
  return `<button type="button" data-action="save" data-id="${esc(e.id)}" data-label="${label ? 1 : ""}" data-title="${esc(e.title)}" aria-pressed="${on}"${aria} class="${label ? "btn" : "grid size-11 place-items-center rounded-full"} ${cls}">${icon("heart", { cls: on ? "fill-[#B4233C] stroke-[#B4233C]" : "" })}${label ? `<span>${on ? "Saved" : "Save"}</span>` : ""}</button>`;
}

function times(slots) {
  const days = [...new Set(slots.map((s) => s.day))];
  return days.map((d) => `<span class="mr-3 inline-flex flex-wrap items-baseline gap-x-1.5 last:mr-0">${
    days.length > 1 ? `<span class="text-sm font-medium text-muted">${fmtWeekday(d)}</span>` : ""}${
    slots.filter((s) => s.day === d).map((s, i) => `<span class="inline-flex items-baseline gap-x-1.5">${i ? '<span class="text-muted">·</span>' : ""}<span class="font-semibold">${s.time}</span></span>`).join("")}</span>`).join("");
}

function eventCard(e, today, slots, children = "") {
  const venue = getVenue(e.venueId);
  const tag = highlightTag(e, today);
  const price = priceLabel(e);
  return `<article class="card g-${esc(e.genre)} group relative flex flex-col">
    <div class="flex gap-3 p-3 sm:flex-col sm:gap-0 sm:p-0">
      ${cover(e, "size-24 shrink-0 self-start rounded-xl sm:aspect-video sm:size-auto sm:w-full sm:self-auto sm:rounded-none")}
      <div class="flex min-w-0 flex-1 flex-col sm:p-4">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1 pr-10 sm:pr-0">${pill(e.genre)}${tag ? `<span class="text-xs font-medium text-muted">${tag}</span>` : ""}</div>
        <h3 class="mt-1.5 line-clamp-2 break-words font-display text-[19px] font-semibold leading-snug sm:text-[21px]">
          <a href="#e-${esc(e.id)}" class="outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-ink group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">${esc(e.title)}</a>
        </h3>
        ${e.subtitle ? `<p class="line-clamp-1 text-[15px] text-muted">${esc(e.subtitle)}</p>` : ""}
        <p class="mt-1 text-sm text-muted">${esc(venue.short)}${venue.area !== venue.short ? ` · ${esc(venue.area)}` : ""}</p>
        <div class="mt-auto flex flex-wrap items-baseline justify-between gap-x-3 pt-2">
          <p class="text-[17px] tabular-nums">${slots ? times(slots) : `<span class="text-[15px] font-medium">${esc(runLabel(e, today))}</span>`}</p>
          ${price ? `<p class="text-sm text-muted">${esc(price)}</p>` : ""}
        </div>
      </div>
    </div>
    ${saveButton(e, { cls: "absolute right-1 top-1 z-10 text-muted sm:right-2 sm:top-2 sm:bg-card/90 sm:text-ink sm:shadow" })}
    ${children ? `<div class="relative z-10 mt-auto border-t border-line p-3">${children}</div>` : ""}
  </article>`;
}
const grid = (cards) => `<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">${cards.join("")}</div>`;

/* ---------- state ---------- */
const PAGE = 30;
const blank = () => ({ venues: [], areas: [], time: "", maxPrice: null, timedOnly: false, q: "" });
const filters = { day: "tonight", genres: [], ...blank() };
let shown = PAGE;
let tbaOpen = false;
let route = null; // { name, id, hash }
let lastList = "";
const scrollAt = {};
const view = $("#view");
const sheet = $("#sheet");
const popup = $("#popup");
const todayNow = () => london(new Date()).day;

/* ---------- home ---------- */
const dayChips = (today) => [
  ["tonight", "Tonight"], ["tomorrow", "Tomorrow"], ["weekend", "This weekend"],
  ...Array.from({ length: 12 }, (_, i) => { const d = addDays(today, i + 2); return [d, `${fmtWeekday(d)} ${Number(d.slice(8))}`]; }),
];

function renderHome() {
  const today = todayNow();
  view.innerHTML = `
    <div class="sticky top-14 z-20 border-b border-line bg-paper/95 backdrop-blur">
      <div id="strip" data-today="${today}" class="no-scrollbar relative mx-auto flex max-w-[1200px] gap-2 overflow-x-auto px-4 py-2 sm:px-6" role="group" aria-label="Choose a day">
        ${dayChips(today).map(([id, label]) => chip("day", id, label, false)).join("")}
        <label id="datechip" class="chip relative cursor-pointer">
          ${icon("calendar", { size: 18 })}<span id="datelabel">Pick date</span>
          <input id="date" type="date" aria-label="Pick a date" min="${today}" class="absolute inset-0 size-full cursor-pointer opacity-0">
        </label>
      </div>
    </div>
    <div class="mx-auto max-w-[1200px] px-4 pt-3 sm:px-6 sm:pt-5">
      <div id="genres" class="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Art form">
        ${chip("genre", "", "All", false, "chip chip-soft")}
        ${GENRES.map((g) => chip("genre", g, `<span class="size-2.5 rounded-full bg-(--g)" aria-hidden="true"></span>${GENRE_LABEL[g]}`, false, `chip chip-soft g-${g}`)).join("")}
      </div>
      <div id="results"></div>
    </div>`;
  updateHome(true);
}

function updateHome(centre) {
  const strip = $("#strip");
  if (!strip) return;
  const now = new Date();
  const today = london(now).day;
  const f = filters;
  if (!["tonight", "tomorrow", "weekend"].includes(f.day) && f.day < today) f.day = "tonight";

  $$('[data-action="day"]', strip).forEach((b) => b.setAttribute("aria-pressed", b.dataset.value === f.day));
  const custom = !dayChips(today).some(([id]) => id === f.day);
  $("#datechip").classList.toggle("chip-on", custom);
  $("#datelabel").textContent = custom ? fmtShort(f.day) : "Pick date";
  $("#date").value = custom ? f.day : "";
  if (centre) {
    const on = $('[aria-pressed="true"]', strip) || (custom && $("#datechip"));
    if (on) strip.scrollLeft = Math.max(0, on.offsetLeft - strip.clientWidth / 2 + on.offsetWidth / 2);
  }
  $$('[data-action="genre"]').forEach((b) => b.setAttribute("aria-pressed", b.dataset.value ? f.genres.includes(b.dataset.value) : f.genres.length === 0));

  const { timed, untimed, tba } = results(DATA.events, f, now);
  const heading = f.day === "tonight" ? "Tonight" : f.day === "tomorrow" ? "Tomorrow" : f.day === "weekend" ? "This weekend" : fmtShort(f.day);
  const active = sheetCount(f);
  const total = timed.length + untimed.length;
  const withEvents = new Set(DATA.events.filter((e) => e.runEnd >= today).map((e) => e.venueId));
  const notListed = VENUES.filter((v) => v.notCovered && !withEvents.has(v.id) &&
    (!f.genres.length || v.genres.some((g) => f.genres.includes(g))) &&
    (!f.venues.length || f.venues.includes(v.id)) &&
    (!f.areas.length || f.areas.includes(v.area)));

  let html = `
    <div class="mb-3 mt-4 flex items-center justify-between gap-3 sm:mt-6">
      <div>
        <h1 class="font-display text-[26px] font-semibold leading-tight sm:text-3xl" aria-live="polite">${heading} <span class="whitespace-nowrap font-sans text-base font-normal text-muted">· ${timed.length} ${timed.length === 1 ? "event" : "events"}</span></h1>
        <p class="text-sm text-muted">${selectedDays(f.day, today).map(fmtShort).join(" and ")}</p>
      </div>
      <div class="flex shrink-0 items-center gap-1">
        ${active ? '<button type="button" data-action="clear" class="min-h-11 px-2 text-sm font-medium underline underline-offset-4">Clear</button>' : ""}
        <button type="button" class="btn" data-action="filters" aria-haspopup="dialog">${icon("sliders")}Filters${active ? `<span class="min-w-5 rounded-full bg-ink px-1.5 text-xs font-semibold leading-5 text-paper">${active}</span>` : ""}</button>
      </div>
    </div>`;
  if (!total) {
    html += `<div class="card px-6 py-14 text-center">
      <p class="font-display text-2xl font-semibold">Nothing ${f.day === "tonight" ? "left tonight" : "listed"} for that</p>
      <p class="mx-auto mt-2 max-w-sm text-muted">Try another day or loosen the filters.</p>
      <div class="mt-5 flex flex-wrap justify-center gap-3">
        <button type="button" class="btn btn-primary" data-action="day" data-value="tomorrow">See tomorrow</button>
        ${active || f.genres.length ? '<button type="button" class="btn" data-action="reset">Reset filters</button>' : ""}
      </div></div>`;
  } else {
    html += grid(timed.slice(0, shown).map((l) => eventCard(l.event, today, l.slots)));
  }
  if (timed.length > shown) html += `<div class="mt-4 text-center"><button type="button" class="btn" data-action="more">Show more (${timed.length - shown})</button></div>`;
  if (untimed.length) {
    html += `<section class="mt-10" aria-labelledby="also">
      <h2 id="also" class="font-display text-xl font-semibold">Also running ${f.day === "tonight" ? "today" : "then"} <span class="font-sans text-base font-normal text-muted">· ${untimed.length}</span></h2>
      <p class="mb-3 text-sm text-muted">Check times on the venue site.</p>
      ${grid(untimed.map((e) => eventCard(e, today)))}</section>`;
  }
  if (tba.length) {
    html += `<details id="tba" class="group/tba mt-10 border-t border-line pt-2"${tbaOpen ? " open" : ""}>
      <summary class="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 font-display text-lg font-semibold">
        <span class="py-1">Coming up <span class="font-sans text-base font-normal text-muted">· ${tba.length}</span><span class="block font-sans text-sm font-normal text-muted">Dates to be announced</span></span>
        <span aria-hidden="true" class="text-2xl font-normal text-muted group-open/tba:rotate-45">+</span>
      </summary><div id="tba-list" class="mt-3"></div></details>`;
  }
  if (notListed.length) {
    html += `<section class="mt-10" aria-labelledby="not-listed">
      <h2 id="not-listed" class="text-sm font-semibold uppercase tracking-wider text-muted">Check these venues directly</h2>
      <ul class="mt-2 flex flex-wrap gap-2">${notListed.map((v) => `<li><a ${ext(v.whatsOn)} class="chip !gap-1 !px-3.5 !text-sm">${esc(v.short)} ${icon("out", { size: 15, cls: "text-muted" })}</a></li>`).join("")}</ul></section>`;
  }
  const box = $("#results");
  if (box.dataset.html !== html) {
    box.dataset.html = html;
    box.innerHTML = html;
    const d = $("#tba", box);
    if (d) {
      const fill = () => { tbaOpen = d.open; const list = $("#tba-list", d); if (d.open && !list.firstChild) list.innerHTML = grid(tba.map((e) => eventCard(e, today))); };
      d.addEventListener("toggle", fill);
      fill();
    }
  }
  if (sheet.open) syncSheet(total);
}

function setFilters(patch, centre) {
  Object.assign(filters, patch);
  shown = PAGE;
  updateHome(centre);
}

/* ---------- filter sheet ---------- */
function buildSheet() {
  const h = "mb-2 text-sm font-semibold uppercase tracking-wider text-muted";
  const chips = (action, options) => `<div class="flex flex-wrap gap-2">${options.map(([v, l]) => chip(action, v, esc(l), false)).join("")}</div>`;
  const areas = [...new Set(VENUES.map((v) => v.area))].sort();
  sheet.innerHTML = `<div class="flex h-full max-h-[inherit] flex-col">
    <div class="flex items-center justify-between border-b border-line py-2 pl-5 pr-3">
      <h2 class="font-display text-xl font-semibold">Filters</h2>
      <button type="button" data-action="close" aria-label="Close filters" class="grid size-11 place-items-center rounded-full hover:bg-soft">${icon("close")}</button>
    </div>
    <div class="flex-1 space-y-6 overflow-y-auto overscroll-contain p-5">
      <div><label for="q" class="${h} block">Search</label><input id="q" type="search" placeholder="Title, person or company" class="field w-full"></div>
      <div><h3 class="${h}">Time of day</h3>${chips("time", [["matinee", "Matinee (before 5pm)"], ["evening", "Evening"]])}</div>
      <div>
        <label for="price" class="${h} flex justify-between"><span>Maximum price</span><span id="price-label" class="text-ink"></span></label>
        <input id="price" type="range" min="0" max="${PRICE_CEILING}" step="5" class="h-11 w-full accent-(--ink)">
        <p class="text-sm text-muted">Compares the cheapest ticket. Events without a listed price stay visible.</p>
      </div>
      <label class="flex min-h-11 cursor-pointer items-center gap-3"><input id="timed" type="checkbox" class="size-5 accent-(--ink)">Only with times listed</label>
      ${["major", "independent"].map((tier) => `<div><h3 class="${h}">${tier === "major" ? "Major venues" : "Independent venues"}</h3>${chips("venue", VENUES.filter((v) => v.tier === tier).map((v) => [v.id, v.short]))}</div>`).join("")}
      <div><h3 class="${h}">Area</h3>${chips("area", areas.map((a) => [a, a]))}</div>
    </div>
    <div class="flex gap-3 border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <button type="button" class="btn" id="sheet-clear" data-action="clear">Clear</button>
      <button type="button" class="btn btn-primary flex-1" id="sheet-show" data-action="close"></button>
    </div></div>`;
  $("#q").addEventListener("input", (e) => setFilters({ q: e.target.value }));
  $("#price").addEventListener("input", (e) => setFilters({ maxPrice: Number(e.target.value) >= PRICE_CEILING ? null : Number(e.target.value) }));
  $("#timed").addEventListener("change", (e) => setFilters({ timedOnly: e.target.checked }));
}
function syncSheet(count) {
  const f = filters;
  if (count === undefined) { const r = results(DATA.events, f, new Date()); count = r.timed.length + r.untimed.length; }
  if ($("#q").value !== f.q) $("#q").value = f.q;
  $("#price").value = f.maxPrice === null ? PRICE_CEILING : f.maxPrice;
  $("#price-label").textContent = f.maxPrice === null ? "Any" : `£${f.maxPrice}`;
  $("#timed").checked = f.timedOnly;
  $$('[data-action="time"]', sheet).forEach((b) => b.setAttribute("aria-pressed", f.time === b.dataset.value));
  $$('[data-action="venue"]', sheet).forEach((b) => b.setAttribute("aria-pressed", f.venues.includes(b.dataset.value)));
  $$('[data-action="area"]', sheet).forEach((b) => b.setAttribute("aria-pressed", f.areas.includes(b.dataset.value)));
  $("#sheet-clear").disabled = sheetCount(f) === 0;
  $("#sheet-show").textContent = `Show ${count} ${count === 1 ? "event" : "events"}`;
}

/* ---------- calendar and reminder popups ---------- */
const calendarLink = (entry) => entry
  ? `<div class="mt-4 grid gap-2"><a class="btn btn-primary" ${ext(googleUrl(entry))}>Google Calendar</a></div>`
  : '<p class="mt-4 text-sm text-muted">Choose a date and time first.</p>';

function openPopup(title, body) {
  popup.setAttribute("aria-label", title);
  popup.innerHTML = `<div class="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
    <div class="mb-3 flex items-start justify-between gap-3">
      <h2 class="font-display text-xl font-semibold leading-snug">${esc(title)}</h2>
      <button type="button" data-action="close" aria-label="Close" class="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-soft">${icon("close")}</button>
    </div>${body}</div>`;
  popup.showModal();
}

function calendarMenu(e, initial) {
  const today = todayNow();
  const title = `Add to calendar: ${e.title}`;
  if (!e.performances.length) {
    const approx = e.datesApproximate;
    const min = !approx && e.runStart > today ? e.runStart : today;
    openPopup(title, `<p class="mb-3 text-sm text-muted">${approx ? "Dates are not announced yet." : "The venue does not list times here."} Enter the performance you are going to.</p>
      <div class="grid grid-cols-2 gap-2">
        <label class="text-sm font-medium">Date<input id="p-day" type="date" class="field mt-1 w-full" min="${esc(min)}"${approx ? "" : ` max="${esc(e.runEnd)}"`}></label>
        <label class="text-sm font-medium">Time<input id="p-time" type="time" class="field mt-1 w-full" value="19:30"></label>
      </div><div id="p-link"></div>`);
    const update = () => {
      const day = $("#p-day").value, time = $("#p-time").value;
      $("#p-link").innerHTML = calendarLink(day && time ? performanceEntry(e, { day, time }) : null);
    };
    $("#p-day").addEventListener("input", update);
    $("#p-time").addEventListener("input", update);
    return update();
  }
  const slots = slotsOf(e).filter((s) => s.day >= today);
  const first = initial || slots[0];
  if (!first) return openPopup(title, '<p class="text-muted">No upcoming performances are listed.</p>');
  const value = (s) => `${s.day} ${s.time}`;
  openPopup(title, `<label class="text-sm font-medium">Performance<select id="p-sel" class="field mt-1 w-full">${
    slots.map((s) => `<option value="${value(s)}"${value(s) === value(first) ? " selected" : ""}>${fmtShort(s.day)}, ${s.time}</option>`).join("")}</select></label><div id="p-link"></div>`);
  const update = () => {
    const [day, time] = $("#p-sel").value.split(" ");
    $("#p-link").innerHTML = calendarLink(performanceEntry(e, { day, time }));
  };
  $("#p-sel").addEventListener("change", update);
  update();
}

function reminderMenu(e) {
  const title = `Remind me to book: ${e.title}`;
  const today = todayNow();
  if (e.bookingOpens && new Date(e.bookingOpens) > new Date()) {
    const at = wallFromIso(e.bookingOpens);
    return openPopup(title, `<p class="text-muted">Public booking opens <strong class="text-ink">${fmtShort(at.day)} at ${at.time}</strong>.</p>${calendarLink(reminderEntry(e, at, true))}`);
  }
  openPopup(title, `<div class="flex flex-wrap gap-2" role="group" aria-label="When">${
    [["tomorrow", "Tomorrow 9:00"], ["friday", "This Friday 9:00"], ["pick", "Pick date…"]].map(([v, l]) => chip("when", v, l, v === "tomorrow")).join("")}</div>
    <label id="p-pick" class="mt-3 block text-sm font-medium" hidden>Remind me on (at 9:00)<input id="p-day" type="date" class="field mt-1 w-full" min="${today}"></label><div id="p-link"></div>`);
  const update = () => {
    const choice = $('[data-action="when"][aria-pressed="true"]', popup).dataset.value;
    $("#p-pick").hidden = choice !== "pick";
    const day = choice === "tomorrow" ? addDays(today, 1) : choice === "friday" ? nextFriday(today) : $("#p-day").value;
    $("#p-link").innerHTML = calendarLink(day ? reminderEntry(e, { day, time: "09:00" }, false) : null);
  };
  $("#p-day").addEventListener("input", update);
  $$('[data-action="when"]', popup).forEach((b) => b.addEventListener("click", () => {
    $$('[data-action="when"]', popup).forEach((x) => x.setAttribute("aria-pressed", x === b));
    update();
  }));
  update();
}

/* ---------- event, saved, venues ---------- */
const actionButton = (action, e, iconName, label) =>
  `<button type="button" class="btn" data-action="${action}" data-id="${esc(e.id)}" aria-haspopup="dialog">${icon(iconName)}${label}</button>`;
const duration = (m) => [m >= 60 && `${Math.floor(m / 60)}h`, m % 60 && `${m % 60}m`].filter(Boolean).join(" ");

function renderEvent(event) {
  const venue = getVenue(event.venueId);
  const now = new Date();
  const today = london(now).day;
  const slots = slotsOf(event).filter((s) => s.day >= today);
  const notes = new Map(event.performances.map((p) => { const w = london(p.start); return [w.day + w.time, p.note]; }));
  const months = [...new Set(slots.map((s) => s.day.slice(0, 7)))];
  const more = upcoming(DATA.events.filter((e) => e.venueId === event.venueId && e.id !== event.id && !e.datesApproximate), today).slice(0, 3);
  const opens = event.bookingOpens && new Date(event.bookingOpens) > now ? wallFromIso(event.bookingOpens) : null;
  const run = event.datesApproximate ? runLabel(event, "")
    : event.runStart === event.runEnd ? fmtDayMonthYear(event.runStart) : `${fmtDayMonth(event.runStart)} – ${fmtDayMonthYear(event.runEnd)}`;
  const book = `<a ${ext(event.url)} class="btn btn-primary w-full text-base">Book on ${esc(venue.short)} ${icon("out")}</a>`;
  const fact = (name, html) => `<li class="flex items-start gap-2.5">${icon(name, { cls: "mt-0.5 shrink-0 text-muted" })}<span>${html}</span></li>`;
  const none = event.performances.length ? "No more performances are listed."
    : event.datesApproximate ? `${run}. See the venue site for news.` : `Dates: ${run}. See the venue site for times.`;

  view.innerHTML = `<div class="mx-auto max-w-[1100px] px-4 pb-4 pt-2 sm:px-6 lg:pb-0">
    <a href="#${esc(lastList)}" class="-ml-1 inline-flex min-h-11 items-center gap-1 font-medium">${icon("back")} Back</a>
    <div class="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr] lg:gap-x-12">
      <article class="min-w-0">
        ${cover(event, "aspect-video rounded-2xl", true, event.title)}
        <div class="mt-4">${pill(event.genre)}</div>
        <h1 class="mt-2 break-words font-display text-[32px] font-semibold leading-[1.15] sm:text-5xl">${esc(event.title)}</h1>
        ${event.subtitle ? `<p class="mt-1.5 text-lg text-muted">${esc(event.subtitle)}</p>` : ""}
        ${event.company && event.company !== event.subtitle ? `<p class="text-muted">${esc(event.company)}</p>` : ""}
        <ul class="mt-5 grid gap-3 border-y border-line py-4 sm:grid-cols-2">
          ${fact("pin", `<a ${ext(mapsUrl(venue))} class="font-medium underline underline-offset-4">${esc(venue.short)}</a>${event.space ? `, ${esc(event.space)}` : ""}<span class="block text-sm text-muted">${esc(venue.area)}</span>`)}
          ${fact("calendar", esc(run))}
          ${event.durationMins ? fact("clock", duration(event.durationMins)) : ""}
          ${fact("ticket", esc(priceRange(event)))}
        </ul>
        ${opens ? `<p class="mt-4 rounded-xl bg-soft px-4 py-3">Booking opens <strong>${fmtWeekday(opens.day)} ${fmtDayMonth(opens.day)} at ${opens.time}</strong>.</p>` : ""}
      </article>
      <aside class="mt-5 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0">
        <div class="space-y-2 lg:sticky lg:top-20">
          <div class="max-lg:hidden">${book}</div>
          <div class="grid grid-cols-2 gap-2">
            <div class="col-span-2 grid">${actionButton("calendar", event, "calendarPlus", "Add to calendar")}</div>
            <div class="col-span-2 grid">${actionButton("remind", event, "bell", "Remind me to book")}</div>
            ${saveButton(event, { label: true })}
            <button type="button" class="btn" data-action="copy" data-id="${esc(event.id)}">${icon("link")}<span aria-live="polite">Copy link</span></button>
          </div>
          <p id="copy-fallback" class="break-all text-sm text-muted" hidden></p>
        </div>
      </aside>
      <div class="min-w-0 lg:col-start-1">
        ${event.description ? `<p class="mt-6 max-w-prose break-words text-[17px] leading-relaxed">${esc(event.description)}</p>` : ""}
        ${event.people.length ? `<section class="mt-6"><h2 class="section">People</h2><ul class="flex flex-wrap gap-2">${event.people.map((p) => `<li class="rounded-full bg-soft px-3 py-1.5 text-sm">${esc(p)}</li>`).join("")}</ul></section>` : ""}
        <section class="mt-8"><h2 class="section">Performances</h2>
          ${!slots.length ? `<p>${esc(none)}</p>` : months.map((m) => `<div class="mb-4">
            <h3 class="mb-1 text-sm font-semibold uppercase tracking-wider text-muted">${fmtMonth(`${m}-01`)}</h3>
            <ul class="card divide-y divide-line">${slots.filter((s) => s.day.startsWith(m)).map((s) => `<li class="flex min-h-14 items-center gap-3 py-1 pl-4 pr-2">
              <span class="w-16 shrink-0 sm:w-24">${fmtWeekday(s.day)} ${Number(s.day.slice(8))}</span>
              <span class="font-semibold tabular-nums">${s.time}</span>
              <span class="min-w-0 flex-1 text-right text-sm">${notes.get(s.day + s.time) ? `<span class="mr-2 text-muted">${esc(notes.get(s.day + s.time))}</span>` : ""}</span>
              <button type="button" data-action="calendar" data-id="${esc(event.id)}" data-slot="${s.day} ${s.time}" aria-haspopup="dialog" aria-label="Add ${fmtShort(s.day)} ${s.time} to calendar" class="grid size-11 shrink-0 place-items-center rounded-full hover:bg-soft">${icon("calendarPlus")}</button>
            </li>`).join("")}</ul></div>`).join("")}
        </section>
      </div>
    </div>
    ${more.length ? `<section class="mt-10"><h2 class="section">More at ${esc(venue.short)}</h2>${grid(more.map((e) => eventCard(e, today)))}</section>` : ""}
    <div class="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-line bg-paper/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-6 sm:px-6 lg:hidden">${book}</div>
  </div>`;
}

const listPage = (body) => `<div class="mx-auto max-w-[1200px] px-4 pt-5 sm:px-6">${body}</div>`;

function renderSaved() {
  const today = todayNow();
  const events = upcoming(DATA.events.filter((e) => saved.includes(e.id)), today);
  const gone = saved.filter((id) => !events.some((e) => e.id === id));
  let body = '<h1 class="page-title">Saved</h1>';
  if (gone.length) body += `<p class="mb-4 rounded-xl bg-soft px-4 py-2">${gone.length} saved ${gone.length === 1 ? "event has" : "events have"} ended or left the listings.<button type="button" class="ml-2 min-h-11 font-medium underline underline-offset-4" data-action="remove-gone">Remove</button></p>`;
  if (!saved.length) {
    body += `<div class="card px-6 py-14 text-center">${icon("heart", { size: 36, cls: "mx-auto text-muted" })}
      <p class="mt-3 font-display text-2xl font-semibold">Nothing saved yet</p>
      <p class="mx-auto mt-2 max-w-sm text-muted">Tap the heart on any event to build your shortlist. It stays on this device.</p>
      <a href="#" class="btn btn-primary mt-5">See what's on</a></div>`;
  } else {
    body += grid(events.map((e) => {
      const next = slotsOf(e).find((s) => s.day >= today);
      return eventCard(e, today, null, `<p class="mb-2 text-sm">${
        e.datesApproximate ? esc(runLabel(e, today)) : next ? `Next: <strong>${fmtShort(next.day)}, ${next.time}</strong>` : "Times on the venue site"}</p>
        <div class="flex flex-wrap gap-2 [&>button]:flex-1 [&>button]:gap-1.5 [&>button]:whitespace-nowrap [&>button]:px-3 [&>button]:text-sm">
          ${actionButton("calendar", e, "calendarPlus", "Add to calendar")}${actionButton("remind", e, "bell", "Remind me to book")}
        </div>`);
    }));
  }
  view.innerHTML = listPage(body);
}

function renderVenues() {
  const today = todayNow();
  view.innerHTML = listPage(`<h1 class="page-title">Venues</h1>` + ["major", "independent"].map((tier) => `<section class="mb-8">
    <h2 class="section">${tier === "major" ? "Major venues" : "Independent venues"}</h2>
    <ul class="grid grid-cols-2 gap-3 lg:grid-cols-4">${VENUES.filter((v) => v.tier === tier).map((v) => {
      const n = DATA.events.filter((e) => e.venueId === v.id && e.runEnd >= today).length;
      return `<li class="card relative flex flex-col px-3 py-4 sm:px-4 transition-colors hover:border-ink/30">
        <a href="#v-${esc(v.id)}" class="font-display text-lg font-semibold leading-snug outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-ink sm:text-xl">${esc(v.short)}</a>
        <span class="text-sm text-muted">${esc(v.area)}</span>
        <span class="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-3 text-sm">
          <span class="flex gap-1.5">${v.genres.map((g) => `<span title="${GENRE_LABEL[g]}" class="g-${g} size-3 rounded-full bg-(--g)"><span class="sr-only">${GENRE_LABEL[g]} </span></span>`).join("")}</span>
          ${v.notCovered && !n ? "" : `<span class="text-muted">${n ? `${n} upcoming` : "None listed"}</span>`}
        </span>
        ${v.notCovered && !n ? `<a ${ext(v.whatsOn)} class="relative z-10 -mb-3 flex min-h-11 items-center gap-1 whitespace-nowrap text-[13px] font-medium underline sm:text-sm underline-offset-4">Check their listings ${icon("out", { size: 15, cls: "shrink-0" })}</a>` : ""}
      </li>`;
    }).join("")}</ul></section>`).join(""));
}

function renderVenue(venue) {
  const today = todayNow();
  const events = upcoming(DATA.events.filter((e) => e.venueId === venue.id), today);
  let body = `<a href="#venues" class="-ml-1 inline-flex min-h-11 items-center gap-1 font-medium">${icon("back")} All venues</a>
    <h1 class="page-title !mb-1 mt-2">${esc(venue.name)}</h1>
    <p class="text-muted">${esc(venue.area)}</p>
    <div class="my-4 flex flex-wrap gap-2">
      <a class="btn !justify-start py-2 text-left" ${ext(mapsUrl(venue))}>${icon("pin", { cls: "shrink-0" })} ${esc(venue.address)}</a>
      ${venue.notCovered ? "" : `<a class="btn" ${ext(venue.whatsOn)}>Venue website ${icon("out")}</a>`}
    </div>`;
  if (venue.notCovered) body += `<div class="card mt-6 p-5"><p>We can't read this venue's website automatically, so anything listed here is entered by hand and may be incomplete. See everything on at ${esc(venue.name)}:</p>
    <a class="btn btn-primary mt-4 w-full sm:w-auto" ${ext(venue.whatsOn)}>Check their listings ${icon("out")}</a></div>`;
  if (events.length || !venue.notCovered) body += `<h2 class="section mt-6">Coming up</h2>${events.length
    ? grid(events.map((e) => eventCard(e, today)))
    : '<p class="card p-8 text-center text-muted">Nothing is listed here at the moment. Check the venue website.</p>'}`;
  view.innerHTML = `<div class="mx-auto max-w-[1200px] px-4 pt-2 sm:px-6">${body}</div>`;
}

/* ---------- routing (location.hash only) ---------- */
const eventById = (id) => DATA.events.find((e) => e.id === id);
function parseRoute() {
  const hash = location.hash.slice(1);
  if (hash === "saved" || hash === "venues") return { name: hash, hash };
  if (hash.startsWith("e-") && eventById(hash.slice(2))) return { name: "event", id: hash.slice(2), hash };
  if (hash.startsWith("v-") && venueById.has(hash.slice(2))) return { name: "venue", id: hash.slice(2), hash };
  return { name: "home", hash: "" };
}

function navigate() {
  const next = parseRoute();
  const prev = route;
  route = next;
  if (sheet.open) sheet.close();
  if (popup.open) popup.close();
  if (next.name !== "event") lastList = next.hash;

  if (next.name === "home") renderHome();
  else if (next.name === "event") renderEvent(eventById(next.id));
  else if (next.name === "saved") renderSaved();
  else if (next.name === "venues") renderVenues();
  else renderVenue(getVenue(next.id));

  $("#nav-venues").toggleAttribute("aria-current", false);
  $("#nav-saved").toggleAttribute("aria-current", false);
  if (next.name === "venues" || next.name === "venue") $("#nav-venues").setAttribute("aria-current", "page");
  if (next.name === "saved") $("#nav-saved").setAttribute("aria-current", "page");

  // Home keeps its place; other lists do when you come back from an event.
  const restore = prev && (next.name === "home" || (prev.name === "event" && next.name !== "event"));
  window.scrollTo({ top: restore ? scrollAt[next.hash] || 0 : 0, behavior: "instant" });
}

/* ---------- events ---------- */
function syncSaved() {
  const badge = $("#saved-count");
  badge.textContent = saved.length;
  badge.hidden = !saved.length;
  if (route && route.name === "saved") return renderSaved();
  $$('[data-action="save"]').forEach((b) => {
    const on = saved.includes(b.dataset.id);
    b.setAttribute("aria-pressed", on);
    $("svg", b).setAttribute("class", on ? "fill-[#B4233C] stroke-[#B4233C]" : "");
    if (b.dataset.label) $("span", b).textContent = on ? "Saved" : "Save";
    else b.setAttribute("aria-label", `${on ? "Remove from" : "Add to"} saved: ${b.dataset.title}`);
  });
  const box = $("#results");
  if (box) delete box.dataset.html; // cached markup no longer matches the DOM
}

function copyLink(button) {
  const url = eventById(button.dataset.id).url;
  const label = $("span", button);
  const failed = () => {
    label.textContent = "Couldn't copy";
    const p = $("#copy-fallback");
    p.textContent = url; // let the visitor select it by hand
    p.hidden = false;
  };
  try {
    navigator.clipboard.writeText(url).then(() => {
      label.textContent = "Link copied";
      setTimeout(() => { label.textContent = "Copy link"; }, 2000);
    }, failed);
  } catch { failed(); }
}

const toggleIn = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
const ACTIONS = {
  day: (v) => setFilters({ day: v }, true),
  genre: (v) => setFilters({ genres: v ? toggleIn(filters.genres, v) : [] }),
  time: (v) => setFilters({ time: filters.time === v ? "" : v }),
  venue: (v) => setFilters({ venues: toggleIn(filters.venues, v) }),
  area: (v) => setFilters({ areas: toggleIn(filters.areas, v) }),
  clear: () => setFilters(blank()),
  reset: () => setFilters({ genres: [], ...blank() }),
  more: () => { shown += PAGE; updateHome(); },
  filters: () => { sheet.showModal(); document.body.style.overflow = "hidden"; syncSheet(); },
  close: (_, b) => b.closest("dialog").close(),
  save: (_, b) => toggleSaved(b.dataset.id),
  "remove-gone": () => {
    const today = todayNow();
    writeSaved(saved.filter((id) => { const e = eventById(id); return e && e.runEnd >= today; }));
  },
  calendar: (_, b) => {
    const [day, time] = (b.dataset.slot || "").split(" ");
    calendarMenu(eventById(b.dataset.id), day ? { day, time } : null);
  },
  remind: (_, b) => reminderMenu(eventById(b.dataset.id)),
  copy: (_, b) => copyLink(b),
};

document.addEventListener("click", (ev) => {
  if (ev.target === sheet || ev.target === popup) return ev.target.close(); // backdrop
  const b = ev.target.closest("[data-action]");
  if (b && ACTIONS[b.dataset.action]) ACTIONS[b.dataset.action](b.dataset.value, b);
  if (ev.target.id === "date") { try { ev.target.showPicker(); } catch { /* not allowed here */ } }
});
document.addEventListener("change", (ev) => {
  if (ev.target.id !== "date" || !ev.target.value) return;
  const today = todayNow();
  if (ev.target.value >= today) setFilters({ day: ev.target.value === today ? "tonight" : ev.target.value }, true);
});
// Broken images fall back to the genre gradient and its name.
document.addEventListener("error", (ev) => {
  const img = ev.target;
  if (img.tagName !== "IMG") return;
  const box = img.parentElement;
  img.remove();
  box.insertAdjacentHTML("beforeend", coverLabel(box.dataset.genre));
}, true);
sheet.addEventListener("close", () => { document.body.style.overflow = ""; });
window.addEventListener("scroll", () => {
  if (route && route.name !== "event" && location.hash.slice(1) === route.hash) scrollAt[route.hash] = window.scrollY;
}, { passive: true });
window.addEventListener("storage", (ev) => { if (ev.key === KEY) { readSaved(); syncSaved(); } });

/* ---------- start ---------- */
(async function start() {
  try { history.scrollRestoration = "manual"; } catch { /* sandboxed */ }
  readSaved();
  syncSaved();
  view.innerHTML = `<div class="mx-auto max-w-[1200px] px-4 py-6 sm:px-6" role="status" aria-label="Loading listings">${grid(Array(6).fill('<div class="card h-[120px] animate-pulse sm:h-[320px]"></div>'))}</div>`;
  try {
    const r = await fetch("data.json");
    if (!r.ok) throw new Error(String(r.status));
    DATA = await r.json();
  } catch {
    view.innerHTML = '<p class="p-8 text-center">Listings could not be loaded. Please reload the page.</p>';
    return;
  }
  VENUES = DATA.venues;
  venueById = new Map(VENUES.map((v) => [v.id, v]));
  const at = london(DATA.generatedAt);
  $("#updated").textContent = `, last updated ${fmtDayMonthYear(at.day)} at ${at.time}`;
  $("#sample").hidden = !DATA.sample;
  buildSheet();
  window.addEventListener("hashchange", navigate);
  navigate();
  setInterval(() => { if (route.name === "home" && !popup.open) updateHome(); }, 60000);
})();
