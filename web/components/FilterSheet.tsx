"use client";
import { useEffect, useRef } from "react";
import { PRICE_CEILING, sheetCount, type Filters } from "@/lib/filters";
import { VENUES } from "@/lib/venues";
import { Close } from "./Icons";

interface Props {
  open: boolean;
  filters: Filters;
  count: number;
  onChange: (patch: Partial<Filters>) => void;
  onClear: () => void;
  onClose: () => void;
}

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

function Chips({ options, selected, onToggle }: { options: [string, string][]; selected: string[]; onToggle: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([v, label]) => (
        <button key={v} type="button" className="chip" aria-pressed={selected.includes(v)} onClick={() => onToggle(v)}>{label}</button>
      ))}
    </div>
  );
}

export function FilterSheet({ open, filters: f, count, onChange, onClear, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  const areas = [...new Set(VENUES.map((v) => v.area))].sort();
  const h = "mb-2 text-sm font-semibold uppercase tracking-wider text-muted";

  return (
    <dialog ref={ref} className="sheet" aria-label="Filters" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="flex h-full max-h-[inherit] flex-col">
        <div className="flex items-center justify-between border-b border-line py-2 pl-5 pr-3">
          <h2 className="font-display text-xl font-semibold">Filters</h2>
          <button type="button" onClick={onClose} aria-label="Close filters" className="grid size-11 place-items-center rounded-full hover:bg-soft"><Close /></button>
        </div>
        <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain p-5">
          <div>
            <label htmlFor="q" className={`${h} block`}>Search</label>
            <input id="q" type="search" value={f.q} onChange={(e) => onChange({ q: e.target.value })} placeholder="Title, person or company" className="field w-full" />
          </div>
          <div>
            <h3 className={h}>Time of day</h3>
            <Chips options={[["matinee", "Matinee (before 5pm)"], ["evening", "Evening"]]} selected={f.time ? [f.time] : []}
              onToggle={(v) => onChange({ time: f.time === v ? "" : (v as Filters["time"]) })} />
          </div>
          <div>
            <label htmlFor="price" className={`${h} flex justify-between`}>
              <span>Maximum price</span>
              <span className="text-ink">{f.maxPrice === null ? "Any" : `£${f.maxPrice}`}</span>
            </label>
            <input id="price" type="range" min={0} max={PRICE_CEILING} step={5} value={f.maxPrice ?? PRICE_CEILING}
              onChange={(e) => onChange({ maxPrice: Number(e.target.value) >= PRICE_CEILING ? null : Number(e.target.value) })}
              className="h-11 w-full accent-(--ink)" />
            <p className="text-sm text-muted">Compares the cheapest ticket. Events without a listed price stay visible.</p>
          </div>
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input type="checkbox" checked={f.timedOnly} onChange={(e) => onChange({ timedOnly: e.target.checked })} className="size-5 accent-(--ink)" />
            Only with times listed
          </label>
          {(["major", "independent"] as const).map((tier) => (
            <div key={tier}>
              <h3 className={h}>{tier === "major" ? "Major venues" : "Independent venues"}</h3>
              <Chips options={VENUES.filter((v) => v.tier === tier).map((v) => [v.id, v.short])} selected={f.venues} onToggle={(v) => onChange({ venues: toggle(f.venues, v) })} />
            </div>
          ))}
          <div>
            <h3 className={h}>Area</h3>
            <Chips options={areas.map((a) => [a, a])} selected={f.areas} onToggle={(v) => onChange({ areas: toggle(f.areas, v) })} />
          </div>
        </div>
        <div className="flex gap-3 border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button type="button" className="btn" onClick={onClear} disabled={sheetCount(f) === 0}>Clear</button>
          <button type="button" className="btn btn-primary flex-1" onClick={onClose}>Show {count} {count === 1 ? "event" : "events"}</button>
        </div>
      </div>
    </dialog>
  );
}
