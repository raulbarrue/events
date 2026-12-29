import { DEFAULT_DURATION, type CalendarEntry, type Wall } from "./ics";
import type { Event, Venue } from "./types";

export function performanceEntry(e: Event, v: Venue, at: Wall): CalendarEntry {
  return {
    uid: `${e.id}-${at.day}-${at.time.replace(":", "")}`,
    title: e.title,
    start: at,
    durationMins: e.durationMins ?? DEFAULT_DURATION,
    location: `${v.name}, ${v.address}`,
    description: `Details and booking: ${e.url}`,
    url: e.url,
    alarmMins: 120,
  };
}

export function reminderEntry(e: Event, at: Wall, opening: boolean): CalendarEntry {
  return {
    uid: `${e.id}-reminder-${at.day}-${at.time.replace(":", "")}`,
    title: `${opening ? "Booking opens" : "Book"}: ${e.title}`,
    start: at,
    durationMins: 30,
    description: `Book here: ${e.url}`,
    url: e.url,
    alarmMins: 0,
  };
}
