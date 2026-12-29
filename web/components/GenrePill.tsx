import { GENRE_LABEL } from "@/lib/genres";
import type { Genre } from "@/lib/types";

export function GenrePill({ genre }: { genre: Genre }) {
  return <span className={`pill g-${genre}`}>{GENRE_LABEL[genre]}</span>;
}
