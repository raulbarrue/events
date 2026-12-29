import Link from "next/link";
import { fmtWeekday } from "@/lib/dates";
import { highlightTag, priceLabel, runLabel, type Slot } from "@/lib/filters";
import type { Event } from "@/lib/types";
import { getVenue } from "@/lib/venues";
import { Cover } from "./Cover";
import { GenrePill } from "./GenrePill";
import { SaveButton } from "./SaveButton";

function Times({ slots }: { slots: Slot[] }) {
  const days = [...new Set(slots.map((s) => s.day))];
  return (
    <>
      {days.map((d) => (
        <span key={d} className="mr-3 inline-flex flex-wrap items-baseline gap-x-1.5 last:mr-0">
          {days.length > 1 && <span className="text-sm font-medium text-muted">{fmtWeekday(d)}</span>}
          {slots.filter((s) => s.day === d).map((s, i) => (
            <span key={s.time + i} className="inline-flex items-baseline gap-x-1.5">
              {i > 0 && <span className="text-muted">·</span>}
              {s.status === "soldout"
                ? <><s className="text-muted">{s.time}</s><span className="text-xs font-semibold uppercase tracking-wide text-muted">Sold out</span></>
                : <span className="font-semibold">{s.time}</span>}
            </span>
          ))}
        </span>
      ))}
    </>
  );
}

export function EventCard({ event, slots, today, children }: { event: Event; slots?: Slot[]; today: string; children?: React.ReactNode }) {
  const venue = getVenue(event.venueId);
  const tag = highlightTag(event, today);
  const price = priceLabel(event);
  return (
    <article className={`card g-${event.genre} group relative flex flex-col`}>
      <div className="flex gap-3 p-3 sm:flex-col sm:gap-0 sm:p-0">
        <Cover event={event} className="size-24 shrink-0 self-start rounded-xl sm:aspect-video sm:size-auto sm:w-full sm:self-auto sm:rounded-none" />
        <div className="flex min-w-0 flex-1 flex-col sm:p-4">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pr-10 sm:pr-0">
            <GenrePill genre={event.genre} />
            {tag && <span className="text-xs font-medium text-muted">{tag}</span>}
          </div>
          <h3 className="mt-1.5 line-clamp-2 break-words font-display text-[19px] font-semibold leading-snug sm:text-[21px]">
            <Link href={`/event/${event.id}/`} prefetch={false} className="outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-ink group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
              {event.title}
            </Link>
          </h3>
          {event.subtitle && <p className="line-clamp-1 text-[15px] text-muted">{event.subtitle}</p>}
          <p className="mt-1 text-sm text-muted">{venue.short}{venue.area !== venue.short && ` · ${venue.area}`}</p>
          <div className="mt-auto flex flex-wrap items-baseline justify-between gap-x-3 pt-2">
            <p className="text-[17px] tabular-nums">{slots ? <Times slots={slots} /> : <span className="text-[15px] font-medium">{runLabel(event, today)}</span>}</p>
            {price && <p className="text-sm text-muted">{price}</p>}
          </div>
        </div>
      </div>
      <SaveButton id={event.id} title={event.title} className="absolute right-1 top-1 z-10 text-muted sm:right-2 sm:top-2 sm:bg-card/90 sm:text-ink sm:shadow" />
      {children && <div className="relative z-10 mt-auto border-t border-line p-3">{children}</div>}
    </article>
  );
}

export const Grid = ({ children }: { children: React.ReactNode }) => (
  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">{children}</div>
);

export const GridSkeleton = () => (
  <div role="status" aria-label="Loading listings">
    <Grid>
      {Array.from({ length: 6 }, (_, i) => <div key={i} className="card h-[120px] animate-pulse sm:h-[320px]" />)}
    </Grid>
  </div>
);
