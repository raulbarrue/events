"use client";
import { useEffect, useRef, useState } from "react";
import { GENRE_LABEL } from "@/lib/genres";
import type { Event } from "@/lib/types";

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Image in a fixed-ratio box; a genre gradient sits underneath and shows if there is no usable image. */
export function Cover({ event, className = "", eager = false, alt }: { event: Event; className?: string; eager?: boolean; alt?: string }) {
  const [broken, setBroken] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (img.current?.complete && img.current.naturalWidth === 0) setBroken(true);
  }, []);
  const h = hash(event.id);
  const show = event.image && !broken;
  return (
    <div
      className={`cover g-${event.genre} relative overflow-hidden ${className}`}
      style={{ "--x": `${15 + (h % 70)}%`, "--y": `${-10 + ((h >> 8) % 50)}%` } as React.CSSProperties}
    >
      {!show && (
        <span className="absolute inset-x-0 bottom-0 p-2 text-center font-display text-[13px] tracking-[0.14em] text-white/90 [font-variant:small-caps] sm:p-4 sm:text-left sm:text-lg">
          {GENRE_LABEL[event.genre].toLowerCase()}
        </span>
      )}
      {show && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={img}
          src={event.image!.startsWith("/") ? `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}${event.image}` : event.image}
          alt={alt ?? ""}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
          className="absolute inset-0 size-full object-cover"
        />
      )}
    </div>
  );
}
