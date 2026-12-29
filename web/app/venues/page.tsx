import type { Metadata } from "next";
import { VenueGrid } from "@/components/VenueViews";

export const metadata: Metadata = { title: "Venues" };
export default function Page() {
  return (
    <div className="mx-auto max-w-[1200px] px-4 pt-5 sm:px-6">
      <h1 className="page-title">Venues</h1>
      <VenueGrid />
    </div>
  );
}
