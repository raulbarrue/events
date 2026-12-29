"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSaved } from "@/lib/storage";
import { Heart } from "./Icons";

export function Header() {
  const n = useSaved().length;
  const path = usePathname();
  const nav = "flex h-11 items-center gap-1.5 rounded-full px-3 text-[15px] font-medium hover:bg-soft aria-[current=page]:bg-soft";
  return (
    <header className="sticky top-0 z-30 h-14 border-b border-line bg-paper/95 backdrop-blur">
      <div className="mx-auto flex h-full max-w-[1200px] items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex min-h-11 items-center font-display text-[21px] font-semibold tracking-tight">
          Curtain Up<span className="ml-1.5 font-normal italic text-muted">London</span>
        </Link>
        <nav className="flex items-center gap-1" aria-label="Main">
          <Link href="/venues/" className={`${nav} max-sm:hidden`} aria-current={path.startsWith("/venue") ? "page" : undefined}>Venues</Link>
          <Link href="/saved/" className={nav} aria-current={path.startsWith("/saved") ? "page" : undefined}>
            <Heart width={18} height={18} />
            Saved
            {n > 0 && <span className="min-w-5 rounded-full bg-ink px-1.5 text-center text-xs font-semibold leading-5 text-paper">{n}</span>}
          </Link>
        </nav>
      </div>
    </header>
  );
}
