"use client";
import Link from "next/link";
import { fmtShort, london } from "@/lib/dates";
import { runLabel, slotsOf, upcoming } from "@/lib/filters";
import { useDataset, useNow, useRememberList } from "@/lib/hooks";
import { removeSaved, useSaved } from "@/lib/storage";
import { CalendarMenu } from "./CalendarMenu";
import { EventCard, Grid, GridSkeleton } from "./EventCard";
import { Heart } from "./Icons";
import { ReminderMenu } from "./ReminderMenu";

export function Saved() {
  const ids = useSaved();
  const now = useNow();
  const { data } = useDataset();
  useRememberList("/saved/");

  let body: React.ReactNode = <GridSkeleton />;
  if (now && data) {
    const today = london(now).day;
    const events = upcoming(data.events.filter((e) => ids.includes(e.id)), today);
    const gone = ids.filter((id) => !events.some((e) => e.id === id));
    body = (
      <>
        {gone.length > 0 && (
          <p className="mb-4 rounded-xl bg-soft px-4 py-2">
            {gone.length} saved {gone.length === 1 ? "event has" : "events have"} ended or left the listings.
            <button type="button" className="ml-2 min-h-11 font-medium underline underline-offset-4" onClick={() => removeSaved(gone)}>Remove</button>
          </p>
        )}
        {ids.length === 0 ? (
          <div className="card px-6 py-14 text-center">
            <Heart width={36} height={36} className="mx-auto text-muted" />
            <p className="mt-3 font-display text-2xl font-semibold">Nothing saved yet</p>
            <p className="mx-auto mt-2 max-w-sm text-muted">Tap the heart on any event to build your shortlist. It stays on this device.</p>
            <Link href="/" className="btn btn-primary mt-5">See what&apos;s on</Link>
          </div>
        ) : (
          <Grid>
            {events.map((e) => {
              const next = slotsOf(e).find((s) => s.day >= today);
              return (
                <EventCard key={e.id} event={e} today={today}>
                  <p className="mb-2 text-sm">
                    {e.datesApproximate ? runLabel(e, today) : next ? <>Next: <strong>{fmtShort(next.day)}, {next.time}</strong></> : "Times on the venue site"}
                  </p>
                  <div className="flex flex-wrap gap-2 [&>button]:flex-1 [&>button]:gap-1.5 [&>button]:whitespace-nowrap [&>button]:px-3 [&>button]:text-sm">
                    <CalendarMenu event={e} today={today} />
                    <ReminderMenu event={e} now={now} today={today} />
                  </div>
                </EventCard>
              );
            })}
          </Grid>
        )}
      </>
    );
  }
  return (
    <div className="mx-auto max-w-[1200px] px-4 pt-5 sm:px-6">
      <h1 className="page-title">Saved</h1>
      {body}
    </div>
  );
}
