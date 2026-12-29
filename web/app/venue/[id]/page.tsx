import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Back, Out, Pin } from "@/components/Icons";
import { VenueEvents } from "@/components/VenueViews";
import { VENUES, mapsUrl } from "@/lib/venues";

type Props = { params: Promise<{ id: string }> };
const find = async (p: Props["params"]) => { const { id } = await p; return VENUES.find((v) => v.id === id); };

export const dynamicParams = false;
export const generateStaticParams = () => VENUES.map((v) => ({ id: v.id }));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await find(params))?.short };
}

export default async function Page({ params }: Props) {
  const venue = await find(params);
  if (!venue) notFound();
  return (
    <div className="mx-auto max-w-[1200px] px-4 pt-2 sm:px-6">
      <Link href="/venues/" className="-ml-1 inline-flex min-h-11 items-center gap-1 font-medium"><Back /> All venues</Link>
      <h1 className="page-title !mb-1 mt-2">{venue.name}</h1>
      <p className="text-muted">{venue.area}</p>
      <div className="my-4 flex flex-wrap gap-2">
        <a className="btn !justify-start py-2 text-left" href={mapsUrl(venue)} target="_blank" rel="noopener noreferrer"><Pin className="shrink-0" /> {venue.address}</a>
        {!venue.notCovered && (
          <a className="btn" href={venue.whatsOn} target="_blank" rel="noopener noreferrer">Venue website <Out /></a>
        )}
      </div>
      {venue.coverageNote && (
        <p className="card mt-6 p-5 text-sm text-muted">
          {venue.coverageNote}{" "}
          <a className="font-medium text-ink underline underline-offset-4" href={venue.whatsOn} target="_blank" rel="noopener noreferrer">Full programme ↗</a>
        </p>
      )}
      {venue.notCovered && (
        <div className="card mt-6 p-5">
          <p>We can&apos;t read this venue&apos;s website automatically, so anything listed here is entered by hand and may be incomplete. See everything on at {venue.name}:</p>
          <a className="btn btn-primary mt-4 w-full sm:w-auto" href={venue.whatsOn} target="_blank" rel="noopener noreferrer">
            Check their listings <Out />
          </a>
        </div>
      )}
      <VenueEvents venueId={venue.id} />
    </div>
  );
}
