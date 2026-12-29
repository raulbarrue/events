"use client";
import { useEffect, useRef } from "react";
import { downloadIcs, googleUrl, type CalendarEntry } from "@/lib/ics";
import { Close } from "./Icons";

/** Small modal used by the calendar and reminder actions (bottom sheet on phones). */
export function Modal({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="popup" aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      {open && (
        <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="mb-3 flex items-start justify-between gap-3">
            <h2 className="font-display text-xl font-semibold leading-snug">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-soft"><Close /></button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function CalendarLinks({ entry }: { entry: CalendarEntry | null }) {
  if (!entry) return <p className="mt-4 text-sm text-muted">Choose a date and time first.</p>;
  return (
    <div className="mt-4 grid gap-2">
      <a className="btn btn-primary" href={googleUrl(entry)} target="_blank" rel="noopener noreferrer">Google Calendar</a>
      <button type="button" className="btn" onClick={() => downloadIcs(entry)}>Apple / Outlook (.ics)</button>
    </div>
  );
}
