"use client";
import Link from "next/link";
import { fmtDayMonth, fmtDayMonthYear, fmtMonth, fmtWeekday, london } from "@/lib/dates";
import { priceRange, runLabel, slotsOf, upcoming } from "@/lib/filters";
import { useDataset, useLastList, useNow } from "@/lib/hooks";
import { wallFromIso } from "@/lib/ics";
import type { Event } from "@/lib/types";
import { getVenue, mapsUrl } from "@/lib/venues";
import { CalendarMenu } from "./CalendarMenu";
import { Cover } from "./Cover";
import { EventCard, Grid } from "./EventCard";
import { GenrePill } from "./GenrePill";
import { Back, Calendar, Clock, Out, Pin, Ticket } from "./Icons";
import { ReminderMenu } from "./ReminderMenu";
import { SaveButton } from "./SaveButton";
import { ShareButton } from "./ShareButton";

const duration = (m: number) => [m >= 60 && `${Math.floor(m / 60)}h`, m % 60 && `${m % 60}m`].filter(Boolean).join(" ");

const STATUS = { limited: "Limited", soldout: "Sold out" } as const;

export function EventDetail({ event }: { event: Event }) {
  const venue = getVenue(event.venueId);
  const back = useLastList();
  const now = useNow();
  const { data } = useDataset();
  const today = now ? london(now).day : null;
  const slots = slotsOf(event).filter((s) => !today || s.day >= today);
  const notes = new Map(event.performances.map((p) => { const w = london(p.start); return [w.day + w.time, p.note]; }));
  const months = [...new Set(slots.map((s) => s.day.slice(0, 7)))];
  const more = data && today
    ? upcoming(data.events.filter((e) => e.venueId === event.venueId && e.id !== event.id && !e.datesApproximate), today).slice(0, 3)
    : [];
  const opens = event.bookingOpens && now && new Date(event.bookingOpens) > now ? wallFromIso(event.bookingOpens) : null;
  const run = event.datesApproximate
    ? runLabel(event, "")
    : event.runStart === event.runEnd ? fmtDayMonthYear(event.runStart) : `${fmtDayMonth(event.runStart)} – ${fmtDayMonthYear(event.runEnd)}`;

  const book = (
    <a href={event.url} target="_blank" rel="noopener noreferrer" className="btn btn-primary w-full text-base">
      Book on {venue.short} <Out />
    </a>
  );
  const fact = "flex items-start gap-2.5";

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-4 pt-2 sm:px-6 lg:pb-0">
      <Link href={back} className="-ml-1 inline-flex min-h-11 items-center gap-1 font-medium"><Back /> Back</Link>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-[auto_1fr] lg:gap-x-12">
        <article className="min-w-0">
          <Cover event={event} eager alt={event.title} className="aspect-video rounded-2xl" />
          <div className="mt-4"><GenrePill genre={event.genre} /></div>
          <h1 className="mt-2 font-display text-[32px] font-semibold leading-[1.15] sm:text-5xl">{event.title}</h1>
          {event.subtitle && <p className="mt-1.5 text-lg text-muted">{event.subtitle}</p>}
          {event.company && event.company !== event.subtitle && <p className="text-muted">{event.company}</p>}

          <ul className="mt-5 grid gap-3 border-y border-line py-4 sm:grid-cols-2">
            <li className={fact}><Pin className="mt-0.5 shrink-0 text-muted" />
              <span><a href={mapsUrl(venue)} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-4">{venue.short}</a>{event.space && `, ${event.space}`}<span className="block text-sm text-muted">{venue.area}</span></span>
            </li>
            <li className={fact}><Calendar className="mt-0.5 shrink-0 text-muted" /><span>{run}</span></li>
            {event.durationMins && <li className={fact}><Clock className="mt-0.5 shrink-0 text-muted" /><span>{duration(event.durationMins)}</span></li>}
            <li className={fact}><Ticket className="mt-0.5 shrink-0 text-muted" /><span>{priceRange(event)}</span></li>
          </ul>

          {opens && <p className="mt-4 rounded-xl bg-soft px-4 py-3">Booking opens <strong>{fmtWeekday(opens.day)} {fmtDayMonth(opens.day)} at {opens.time}</strong>.</p>}
        </article>

        {/* Actions: under the facts on phones, a sticky side column on desktop. */}
        <aside className="mt-5 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0">
          <div className="space-y-2 lg:sticky lg:top-20">
            <div className="max-lg:hidden">{book}</div>
            <div className="grid grid-cols-2 gap-2">
              {now && today && (
                <>
                  <div className="col-span-2 grid"><CalendarMenu event={event} today={today} /></div>
                  <div className="col-span-2 grid"><ReminderMenu event={event} now={now} today={today} /></div>
                </>
              )}
              <SaveButton id={event.id} title={event.title} label />
              <ShareButton title={event.title} />
            </div>
          </div>
        </aside>

        <div className="min-w-0 lg:col-start-1">
          {event.description && <p className="mt-6 max-w-prose text-[17px] leading-relaxed">{event.description}</p>}
          {event.people.length > 0 && (
            <section className="mt-6">
              <h2 className="section">People</h2>
              <ul className="flex flex-wrap gap-2">
                {event.people.map((p) => <li key={p} className="rounded-full bg-soft px-3 py-1.5 text-sm">{p}</li>)}
              </ul>
            </section>
          )}

          <section className="mt-8">
            <h2 className="section">Performances</h2>
            {slots.length === 0 ? (
              <p>{event.performances.length ? "No more performances are listed." : event.datesApproximate ? `${run}. See the venue site for news.` : `Dates: ${run}. See the venue site for times.`}</p>
            ) : (
              months.map((m) => (
                <div key={m} className="mb-4">
                  <h3 className="mb-1 text-sm font-semibold uppercase tracking-wider text-muted">{fmtMonth(`${m}-01`)}</h3>
                  <ul className="card divide-y divide-line">
                    {slots.filter((s) => s.day.startsWith(m)).map((s, i) => (
                      <li key={i} className="flex min-h-14 items-center gap-3 py-1 pl-4 pr-2">
                        <span className="w-16 shrink-0 sm:w-24">{fmtWeekday(s.day)} {Number(s.day.slice(8))}</span>
                        <span className={`font-semibold tabular-nums ${s.status === "soldout" ? "text-muted line-through" : ""}`}>{s.time}</span>
                        <span className="min-w-0 flex-1 text-right text-sm">
                          {notes.get(s.day + s.time) && <span className="mr-2 text-muted">{notes.get(s.day + s.time)}</span>}
                          {(s.status === "limited" || s.status === "soldout") && (
                            <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${s.status === "limited" ? "bg-warn text-warn-ink" : "bg-soft text-muted"}`}>{STATUS[s.status]}</span>
                          )}
                        </span>
                        {today && <CalendarMenu event={event} today={today} slot={s} compact />}
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </section>
        </div>
      </div>

      {more.length > 0 && today && (
        <section className="mt-10">
          <h2 className="section">More at {venue.short}</h2>
          <Grid>{more.map((e) => <EventCard key={e.id} event={e} today={today} />)}</Grid>
        </section>
      )}

      <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-line bg-paper/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-6 sm:px-6 lg:hidden">
        {book}
      </div>
    </div>
  );
}
