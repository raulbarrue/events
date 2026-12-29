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
        <a className="btn" href={venue.url} target="_blank" rel="noopener noreferrer">Venue website <Out /></a>
      </div>
      <h2 className="section mt-6">Coming up</h2>
      <VenueEvents venueId={venue.id} />
    </div>
  );
}
