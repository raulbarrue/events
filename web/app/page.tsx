import { Suspense } from "react";
import { GridSkeleton } from "@/components/EventCard";
import { Home } from "@/components/Home";

export default function Page() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6"><GridSkeleton /></div>}>
      <Home />
    </Suspense>
  );
}
