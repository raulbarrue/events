import { GENRES, GENRE_LABEL } from "@/lib/genres";
import type { Genre } from "@/lib/types";

export function GenreChips({ selected, onChange }: { selected: Genre[]; onChange: (g: Genre[]) => void }) {
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Art form">
      <button type="button" className="chip chip-soft" aria-pressed={selected.length === 0} onClick={() => onChange([])}>All</button>
      {GENRES.map((g) => {
        const on = selected.includes(g);
        return (
          <button key={g} type="button" className={`chip chip-soft g-${g}`} aria-pressed={on}
            onClick={() => onChange(on ? selected.filter((x) => x !== g) : [...selected, g])}>
            <span className="size-2.5 rounded-full bg-(--g)" aria-hidden="true" />
            {GENRE_LABEL[g]}
          </button>
        );
      })}
    </div>
  );
}
