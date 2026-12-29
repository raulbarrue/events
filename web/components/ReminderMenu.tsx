"use client";
import { useState } from "react";
import { reminderEntry } from "@/lib/calendar-entries";
import { addDays, fmtShort, nextFriday } from "@/lib/dates";
import { wallFromIso } from "@/lib/ics";
import type { Event } from "@/lib/types";
import { Bell } from "./Icons";
import { CalendarLinks, Modal } from "./Menu";

function Picker({ event, now, today }: { event: Event; now: Date; today: string }) {
  const [choice, setChoice] = useState("tomorrow");
  const [picked, setPicked] = useState("");
  const opens = event.bookingOpens;
  if (opens && new Date(opens).getTime() > now.getTime()) {
    const at = wallFromIso(opens);
    return (
      <>
        <p className="text-muted">Public booking opens <strong className="text-ink">{fmtShort(at.day)} at {at.time}</strong>.</p>
        <CalendarLinks entry={reminderEntry(event, at, true)} />
      </>
    );
  }
  const day = choice === "tomorrow" ? addDays(today, 1) : choice === "friday" ? nextFriday(today) : picked;
  const options = [["tomorrow", "Tomorrow 9:00"], ["friday", "This Friday 9:00"], ["pick", "Pick date…"]];
  return (
    <>
      <div className="flex flex-wrap gap-2" role="group" aria-label="When">
        {options.map(([v, l]) => (
          <button key={v} type="button" className="chip" aria-pressed={choice === v} onClick={() => setChoice(v)}>{l}</button>
        ))}
      </div>
      {choice === "pick" && (
        <label className="mt-3 block text-sm font-medium">Remind me on (at 9:00)
          <input type="date" className="field mt-1 w-full" min={today} value={picked} onChange={(e) => setPicked(e.target.value)} />
        </label>
      )}
      <CalendarLinks entry={day ? reminderEntry(event, { day, time: "09:00" }, false) : null} />
    </>
  );
}

export function ReminderMenu({ event, now, today }: { event: Event; now: Date; today: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Bell />
        Remind me to book
      </button>
      <Modal title={`Remind me to book: ${event.title}`} open={open} onClose={() => setOpen(false)}>
        <Picker event={event} now={now} today={today} />
      </Modal>
    </>
  );
}
