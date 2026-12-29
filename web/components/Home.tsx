"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { fmtShort, london } from "@/lib/dates";
import { parseFilters, results, selectedDays, sheetCount, toQuery, type Filters } from "@/lib/filters";
import { useDataset, useNow, useRememberList } from "@/lib/hooks";
import { DayStrip } from "./DayStrip";
import { EventCard, Grid, GridSkeleton } from "./EventCard";
import { FilterSheet } from "./FilterSheet";
import { GenreChips } from "./GenreChips";
import { Sliders } from "./Icons";
import { NotListed } from "./NotListed";

const PAGE = 30;

export function Home() {
  const params = useSearchParams();
  const f = parseFilters(new URLSearchParams(params.toString()));
  const now = useNow();
  const { data, error } = useDataset();
  const [sheet, setSheet] = useState(false);
  const [tbaOpen, setTbaOpen] = useState(false);
  const [more, setMore] = useState({ key: "", n: PAGE });
  useRememberList(`/${toQuery(f)}`);

  const update = (patch: Partial<Filters>) =>
    window.history.replaceState(null, "", `${window.location.pathname}${toQuery({ ...f, ...patch })}`);
  const clear = () => update({ venues: [], areas: [], time: "", maxPrice: null, timedOnly: false, q: "" });

  if (error) return <p className="p-8 text-center">Listings could not be loaded. Please reload the page.</p>;
  if (!now || !data) return <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6"><h1 className="sr-only">What&apos;s on in London</h1><GridSkeleton /></div>;

  const today = london(now).day;
  if (f.day !== "tonight" && f.day !== "tomorrow" && f.day !== "weekend" && f.day < today) f.day = "tonight";
  const { timed, untimed, tba } = results(data.events, f, now);
  const days = selectedDays(f.day, today);
  const heading = f.day === "tonight" ? "Tonight" : f.day === "tomorrow" ? "Tomorrow" : f.day === "weekend" ? "This weekend" : fmtShort(f.day);
  const active = sheetCount(f);
  const total = timed.length + untimed.length;
  const limit = more.key === toQuery(f) ? more.n : PAGE;

  return (
    <>
      <DayStrip day={f.day} today={today} onChange={(day) => update({ day })} />
      <div className="mx-auto max-w-[1200px] px-4 pt-3 sm:px-6 sm:pt-5">
        <GenreChips selected={f.genres} onChange={(genres) => update({ genres })} />

        <div className="mb-3 mt-4 flex items-center justify-between gap-3 sm:mt-6">
          <div>
            <h1 className="font-display text-[26px] font-semibold leading-tight sm:text-3xl" aria-live="polite">
              {heading} <span className="whitespace-nowrap font-sans text-base font-normal text-muted">· {timed.length} {timed.length === 1 ? "event" : "events"}</span>
            </h1>
            <p className="text-sm text-muted">{days.map(fmtShort).join(" and ")}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {active > 0 && <button type="button" onClick={clear} className="min-h-11 px-2 text-sm font-medium underline underline-offset-4">Clear</button>}
            <button type="button" className="btn" onClick={() => setSheet(true)} aria-haspopup="dialog">
              <Sliders />
              Filters
              {active > 0 && <span className="min-w-5 rounded-full bg-ink px-1.5 text-xs font-semibold leading-5 text-paper">{active}</span>}
            </button>
          </div>
        </div>

        {total === 0 ? (
          <div className="card px-6 py-14 text-center">
            <p className="font-display text-2xl font-semibold">Nothing {f.day === "tonight" ? "left tonight" : "listed"} for that</p>
            <p className="mx-auto mt-2 max-w-sm text-muted">Try another day or loosen the filters.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button type="button" className="btn btn-primary" onClick={() => update({ day: "tomorrow" })}>See tomorrow</button>
              {(active > 0 || f.genres.length > 0) && (
                <button type="button" className="btn" onClick={() => update({ genres: [], venues: [], areas: [], time: "", maxPrice: null, timedOnly: false, q: "" })}>Reset filters</button>
              )}
            </div>
          </div>
        ) : (
          <Grid>
            {timed.slice(0, limit).map((l) => <EventCard key={l.event.id} event={l.event} slots={l.slots} today={today} />)}
          </Grid>
        )}
        {timed.length > limit && (
          <div className="mt-4 text-center">
            <button type="button" className="btn" onClick={() => setMore({ key: toQuery(f), n: limit + PAGE })}>Show more ({timed.length - limit})</button>
          </div>
        )}

        {untimed.length > 0 && (
          <section className="mt-10" aria-labelledby="also">
            <h2 id="also" className="font-display text-xl font-semibold">
              Also running {f.day === "tonight" ? "today" : "then"} <span className="font-sans text-base font-normal text-muted">· {untimed.length}</span>
            </h2>
            <p className="mb-3 text-sm text-muted">Check times on the venue site.</p>
            <Grid>{untimed.map((e) => <EventCard key={e.id} event={e} today={today} />)}</Grid>
          </section>
        )}

        {tba.length > 0 && (
          <details className="group/tba mt-10 border-t border-line pt-2" onToggle={(e) => setTbaOpen(e.currentTarget.open)}>
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 font-display text-lg font-semibold">
              <span className="py-1">Coming up <span className="font-sans text-base font-normal text-muted">· {tba.length}</span><span className="block font-sans text-sm font-normal text-muted">Dates to be announced</span></span>
              <span aria-hidden="true" className="text-2xl font-normal text-muted group-open/tba:rotate-45">+</span>
            </summary>
            {tbaOpen && <div className="mt-3"><Grid>{tba.map((e) => <EventCard key={e.id} event={e} today={today} />)}</Grid></div>}
          </details>
        )}
        <NotListed filters={f} />
      </div>
      <FilterSheet open={sheet} filters={f} count={total} onChange={update} onClear={clear} onClose={() => setSheet(false)} />
    </>
  );
}
