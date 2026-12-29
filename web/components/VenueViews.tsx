"use client";
import Link from "next/link";
import { london } from "@/lib/dates";
import { upcoming } from "@/lib/filters";
import { GENRE_LABEL } from "@/lib/genres";
import { useDataset, useNow, useRememberList } from "@/lib/hooks";
import { getVenue, VENUES } from "@/lib/venues";
import { EventCard, Grid, GridSkeleton } from "./EventCard";
import { Out } from "./Icons";

export function VenueGrid() {
  const now = useNow();
  const { data } = useDataset();
  useRememberList("/venues/");
  const today = now ? london(now).day : "";
  return (
    <>
      {(["major", "independent"] as const).map((tier) => (
        <section key={tier} className="mb-8">
          <h2 className="section">{tier === "major" ? "Major venues" : "Independent venues"}</h2>
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {VENUES.filter((v) => v.tier === tier).map((v) => {
              const n = data && now ? data.events.filter((e) => e.venueId === v.id && e.runEnd >= today).length : null;
              return (
                <li key={v.id} className="card relative flex flex-col px-3 py-4 sm:px-4 transition-colors hover:border-ink/30">
                  <Link href={`/venue/${v.id}/`} prefetch={false} className="font-display text-lg font-semibold leading-snug outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-ink sm:text-xl">
                    {v.short}
                  </Link>
                  <span className="text-sm text-muted">{v.area}</span>
                  <span className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-3 text-sm">
                    <span className="flex gap-1.5">
                      {v.genres.map((g) => <span key={g} title={GENRE_LABEL[g]} className={`g-${g} size-3 rounded-full bg-(--g)`}><span className="sr-only">{GENRE_LABEL[g]} </span></span>)}
                    </span>
                    {v.notCovered && !n ? null : <span className="text-muted">{n === null ? "" : n === 0 ? "None listed" : `${n} upcoming`}</span>}
                  </span>
                  {v.notCovered && !n && (
                    <a href={v.whatsOn} target="_blank" rel="noopener noreferrer" className="relative z-10 -mb-3 flex min-h-11 items-center gap-1 whitespace-nowrap text-[13px] font-medium underline sm:text-sm underline-offset-4">
                      Check their listings <Out width={15} height={15} className="shrink-0" />
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}

export function VenueEvents({ venueId }: { venueId: string }) {
  const now = useNow();
  const { data } = useDataset();
  useRememberList(`/venue/${venueId}/`);
  if (!now || !data) return getVenue(venueId).notCovered ? null : <GridSkeleton />;
  const today = london(now).day;
  const events = upcoming(data.events.filter((e) => e.venueId === venueId), today);
  const venue = getVenue(venueId);
  if (!events.length && venue.notCovered) return null; // the page already explains and links out
  return (
    <>
      <h2 className="section mt-6">Coming up</h2>
      {events.length ? (
        <Grid>{events.map((e) => <EventCard key={e.id} event={e} today={today} />)}</Grid>
      ) : (
        <p className="card p-8 text-center text-muted">Nothing is listed here at the moment. Check the venue website.</p>
      )}
    </>
  );
}
