"use client";
import Link from "next/link";
import { fmtDayMonthYear, london } from "@/lib/dates";
import { useDataset } from "@/lib/hooks";

export function Footer() {
  const { data } = useDataset();
  const at = data ? london(data.generatedAt) : null;
  return (
    <footer className="mt-12 border-t border-line">
      <div className="mx-auto max-w-[1200px] px-4 py-8 text-sm text-muted sm:px-6">
        {data?.sample && <p className="mb-2 font-semibold text-ink">You are viewing sample data, not real listings.</p>}
        <p>
          Listings are collected from venue websites{at && `, last updated ${fmtDayMonthYear(at.day)} at ${at.time}`}. Always check the venue before you travel.
        </p>
        <Link href="/venues/" className="mt-1 inline-flex min-h-11 items-center font-medium text-ink underline underline-offset-4">All venues</Link>
      </div>
    </footer>
  );
}
