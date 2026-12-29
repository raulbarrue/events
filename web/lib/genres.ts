import type { Genre } from "./types";

export const GENRES: Genre[] = ["theatre", "opera", "ballet", "classical", "dance"];
export const GENRE_LABEL: Record<Genre, string> = {
  theatre: "Theatre", opera: "Opera", ballet: "Ballet", classical: "Classical", dance: "Dance",
};
