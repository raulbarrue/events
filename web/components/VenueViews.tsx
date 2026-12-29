"use client";
import Link from "next/link";
import { london } from "@/lib/dates";
import { upcoming } from "@/lib/filters";
import { GENRE_LABEL } from "@/lib/genres";
import { useDataset, useNow, useRememberList } from "@/lib/hooks";
import { VENUES } from "@/lib/venues";
import { EventCard, Grid, GridSkeleton } from "./EventCard";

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
                <li key={v.id}>
                  <Link href={`/venue/${v.id}/`} prefetch={false} className="card flex h-full flex-col p-4 transition-colors hover:border-ink/30">
                    <span className="font-display text-lg font-semibold leading-snug sm:text-xl">{v.short}</span>
                    <span className="text-sm text-muted">{v.area}</span>
                    <span className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-3 text-sm">
                      <span className="flex gap-1.5">
                        {v.genres.map((g) => <span key={g} title={GENRE_LABEL[g]} className={`g-${g} size-3 rounded-full bg-(--g)`}><span className="sr-only">{GENRE_LABEL[g]} </span></span>)}
                      </span>
                      <span className="text-muted">{n === null ? "" : n === 0 ? "None listed" : `${n} upcoming`}</span>
                    </span>
                  </Link>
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
  if (!now || !data) return <GridSkeleton />;
  const today = london(now).day;
  const events = upcoming(data.events.filter((e) => e.venueId === venueId), today);
  if (!events.length) return <p className="card p-8 text-center text-muted">Nothing is listed here at the moment. Check the venue website.</p>;
  return <Grid>{events.map((e) => <EventCard key={e.id} event={e} today={today} />)}</Grid>;
}
