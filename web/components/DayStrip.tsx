"use client";
import { useEffect, useRef } from "react";
import { addDays, fmtShort, fmtWeekday } from "@/lib/dates";
import { Calendar } from "./Icons";

export function DayStrip({ day, today, onChange }: { day: string; today: string; onChange: (d: string) => void }) {
  const chips = [
    { id: "tonight", label: "Tonight" },
    { id: "tomorrow", label: "Tomorrow" },
    { id: "weekend", label: "This weekend" },
    ...Array.from({ length: 12 }, (_, i) => {
      const d = addDays(today, i + 2);
      return { id: d, label: `${fmtWeekday(d)} ${Number(d.slice(8))}` };
    }),
  ];
  const custom = !chips.some((c) => c.id === day);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = strip.current;
    const on = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (el && on) el.scrollLeft = Math.max(0, on.offsetLeft - el.clientWidth / 2 + on.offsetWidth / 2);
  }, [day]);

  return (
    <div className="sticky top-14 z-20 border-b border-line bg-paper/95 backdrop-blur">
      <div ref={strip} className="no-scrollbar relative mx-auto flex max-w-[1200px] gap-2 overflow-x-auto px-4 py-2 sm:px-6" role="group" aria-label="Choose a day">
        {chips.map((c) => (
          <button key={c.id} type="button" className="chip" aria-pressed={day === c.id} onClick={() => onChange(c.id)}>{c.label}</button>
        ))}
        <label className={`chip relative cursor-pointer ${custom ? "chip-on" : ""}`}>
          <Calendar width={18} height={18} />
          <span>{custom ? fmtShort(day) : "Pick date"}</span>
          <input
            type="date"
            aria-label="Pick a date"
            min={today}
            value={custom ? day : ""}
            onChange={(e) => e.target.value && onChange(e.target.value === today ? "tonight" : e.target.value)}
            onClick={(e) => { try { e.currentTarget.showPicker(); } catch {} }}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </label>
      </div>
    </div>
  );
}
