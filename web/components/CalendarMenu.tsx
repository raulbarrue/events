"use client";
import { useState } from "react";
import { performanceEntry } from "@/lib/calendar-entries";
import { fmtShort } from "@/lib/dates";
import { slotsOf, type Slot } from "@/lib/filters";
import type { Event } from "@/lib/types";
import { getVenue } from "@/lib/venues";
import { CalendarPlus } from "./Icons";
import { CalendarLinks, Modal } from "./Menu";

function Picker({ event, today, initial }: { event: Event; today: string; initial?: Slot }) {
  const slots = slotsOf(event).filter((s) => s.day >= today);
  const first = initial ?? slots.find((s) => s.status !== "soldout") ?? slots[0];
  const [sel, setSel] = useState(first ? `${first.day} ${first.time}` : "");
  const [day, setDay] = useState("");
  const [time, setTime] = useState("19:30");
  const venue = getVenue(event.venueId);

  if (event.performances.length === 0) {
    const approx = event.datesApproximate;
    const min = !approx && event.runStart > today ? event.runStart : today;
    return (
      <>
        <p className="mb-3 text-sm text-muted">{approx ? "Dates are not announced yet." : "The venue does not list times here."} Enter the performance you are going to.</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-sm font-medium">Date
            <input type="date" className="field mt-1 w-full" min={min} max={approx ? undefined : event.runEnd} value={day} onChange={(e) => setDay(e.target.value)} />
          </label>
          <label className="text-sm font-medium">Time
            <input type="time" className="field mt-1 w-full" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>
        <CalendarLinks entry={day && time ? performanceEntry(event, venue, { day, time }) : null} />
      </>
    );
  }
  if (!sel) return <p className="text-muted">No upcoming performances are listed.</p>;
  const [d, t] = sel.split(" ");
  return (
    <>
      <label className="text-sm font-medium">Performance
        <select className="field mt-1 w-full" value={sel} onChange={(e) => setSel(e.target.value)}>
          {slots.map((s, i) => (
            <option key={i} value={`${s.day} ${s.time}`}>{fmtShort(s.day)}, {s.time}{s.status === "soldout" ? " (sold out)" : ""}</option>
          ))}
        </select>
      </label>
      <CalendarLinks entry={performanceEntry(event, venue, { day: d, time: t })} />
    </>
  );
}

export function CalendarMenu({ event, today, slot, compact = false }: { event: Event; today: string; slot?: Slot; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
        aria-label={compact && slot ? `Add ${fmtShort(slot.day)} ${slot.time} to calendar` : undefined}
        className={compact ? "grid size-11 shrink-0 place-items-center rounded-full hover:bg-soft" : "btn"}>
        <CalendarPlus />
        {!compact && "Add to calendar"}
      </button>
      <Modal title={`Add to calendar: ${event.title}`} open={open} onClose={() => setOpen(false)}>
        <Picker event={event} today={today} initial={slot} />
      </Modal>
    </>
  );
}
