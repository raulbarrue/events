/**
 * All dates are handled as Europe/London wall-clock values: days are "YYYY-MM-DD"
 * strings and times "HH:MM", so the visitor's own timezone never matters.
 */
export const TZ = "Europe/London";

const partsFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function london(instant: Date | string): { day: string; time: string } {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(instant)).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

const utcNoon = (day: string) => new Date(`${day}T12:00:00Z`);
export const addDays = (day: string, n: number) => new Date(utcNoon(day).getTime() + n * 864e5).toISOString().slice(0, 10);
export const weekday = (day: string) => utcNoon(day).getUTCDay(); // 0 = Sunday
export const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(utcNoon(s).getTime()) && addDays(s, 0) === s;

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...opts });
const F = {
  wd: fmt({ weekday: "short" }),
  dm: fmt({ day: "numeric", month: "short" }),
  dmy: fmt({ day: "numeric", month: "short", year: "numeric" }),
  month: fmt({ month: "long", year: "numeric" }),
};
export const fmtWeekday = (d: string) => F.wd.format(utcNoon(d));
export const fmtDayMonth = (d: string) => F.dm.format(utcNoon(d));
export const fmtDayMonthYear = (d: string) => F.dmy.format(utcNoon(d));
export const fmtMonth = (d: string) => F.month.format(utcNoon(d));
export const fmtShort = (d: string) => `${fmtWeekday(d)} ${fmtDayMonth(d)}`;

export function fmtRun(start: string, end: string, today: string): string {
  if (start === end) return fmtShort(start);
  if (start <= today) return `Until ${end.slice(0, 4) === today.slice(0, 4) ? fmtDayMonth(end) : fmtDayMonthYear(end)}`;
  if (start.slice(0, 7) === end.slice(0, 7)) return `${Number(start.slice(8))} – ${fmtDayMonth(end)}`;
  return `${fmtDayMonth(start)} – ${fmtDayMonth(end)}`;
}

/** Saturday and Sunday of the coming (or current) weekend. */
export function weekendDays(today: string): string[] {
  const wd = weekday(today);
  if (wd === 0) return [today];
  const sat = addDays(today, 6 - wd);
  return [sat, addDays(sat, 1)];
}

/** Next Friday strictly after today. */
export const nextFriday = (today: string) => addDays(today, ((5 - weekday(today) + 7) % 7) || 7);
