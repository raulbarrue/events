"use client";
import { toggleSaved, useSaved } from "@/lib/storage";
import { Heart } from "./Icons";

export function SaveButton({ id, title, className = "", label = false }: { id: string; title: string; className?: string; label?: boolean }) {
  const on = useSaved().includes(id);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label ? undefined : `${on ? "Remove from" : "Add to"} saved: ${title}`}
      onClick={() => toggleSaved(id)}
      className={`${label ? "btn" : "grid size-11 place-items-center rounded-full"} ${className}`}
    >
      <Heart className={on ? "fill-[#B4233C] stroke-[#B4233C]" : ""} />
      {label && (on ? "Saved" : "Save")}
    </button>
  );
}
