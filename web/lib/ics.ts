import { TZ, london } from "./dates";

/** London wall-clock time. */
export interface Wall { day: string; time: string }

export interface CalendarEntry {
  uid: string;
  title: string;
  start: Wall;
  durationMins: number;
  location?: string;
  description?: string;
  url?: string;
  /** Minutes before the start at which to alert. */
  alarmMins: number;
}

export const DEFAULT_DURATION = 150;

const stamp = (w: Wall) => `${w.day.replaceAll("-", "")}T${w.time.replace(":", "")}00`;

/** Wall-clock end. Arithmetic is done on the wall clock (events never meaningfully straddle a DST change). */
export function endOf(start: Wall, mins: number): Wall {
  const d = new Date(Date.parse(`${start.day}T${start.time}:00Z`) + mins * 60_000).toISOString();
  return { day: d.slice(0, 10), time: d.slice(11, 16) };
}

/** Accepts an ISO datetime (with or without offset) or a plain date. */
export function wallFromIso(iso: string): Wall {
  if (/([+-]\d{2}:\d{2}|Z)$/.test(iso)) return london(iso);
  const [day, time] = iso.split("T");
  return { day, time: time?.slice(0, 5) ?? "09:00" };
}

const escape = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** RFC 5545: lines are folded at 75 octets. */
function fold(line: string): string {
  const enc = new TextEncoder();
  let out = "", len = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (len + n > 75) { out += "\r\n "; len = 1; }
    out += ch;
    len += n;
  }
  return out;
}

const VTIMEZONE = [
  "BEGIN:VTIMEZONE", `TZID:${TZ}`,
  "BEGIN:DAYLIGHT", "TZOFFSETFROM:+0000", "TZOFFSETTO:+0100", "TZNAME:BST", "DTSTART:19700329T010000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "END:DAYLIGHT",
  "BEGIN:STANDARD", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0000", "TZNAME:GMT", "DTSTART:19701025T020000", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD",
  "END:VTIMEZONE",
];

export function buildIcs(e: CalendarEntry, now = new Date()): string {
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Curtain Up London//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    ...VTIMEZONE,
    "BEGIN:VEVENT",
    `UID:${e.uid}@curtainup.local`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d{3}/g, "")}`,
    `DTSTART;TZID=${TZ}:${stamp(e.start)}`,
    `DTEND;TZID=${TZ}:${stamp(endOf(e.start, e.durationMins))}`,
    `SUMMARY:${escape(e.title)}`,
    ...(e.location ? [`LOCATION:${escape(e.location)}`] : []),
    ...(e.description ? [`DESCRIPTION:${escape(e.description)}`] : []),
    ...(e.url ? [`URL:${e.url}`] : []),
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escape(e.title)}`, `TRIGGER:-PT${e.alarmMins}M`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

export function googleUrl(e: CalendarEntry): string {
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: e.title,
    dates: `${stamp(e.start)}/${stamp(endOf(e.start, e.durationMins))}`,
    ctz: TZ,
    details: e.description ?? e.url ?? "",
    location: e.location ?? "",
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}

export function downloadIcs(e: CalendarEntry) {
  const url = URL.createObjectURL(new Blob([buildIcs(e)], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${e.uid}.ics`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
