import type { Filters } from "@/lib/filters";
import { VENUES } from "@/lib/venues";
import { Out } from "./Icons";

/** Venues we can't collect automatically, narrowed by the art form, venue and area filters. */
export function NotListed({ filters: f }: { filters: Filters }) {
  const venues = VENUES.filter(
    (v) => v.notCovered &&
      (!f.genres.length || v.genres.some((g) => f.genres.includes(g))) &&
      (!f.venues.length || f.venues.includes(v.id)) &&
      (!f.areas.length || f.areas.includes(v.area)),
  );
  if (!venues.length) return null;
  return (
    <section className="mt-10" aria-labelledby="not-listed">
      <h2 id="not-listed" className="text-sm font-semibold uppercase tracking-wider text-muted">Check these venues directly</h2>
      <ul className="mt-2 flex flex-wrap gap-2">
        {venues.map((v) => (
          <li key={v.id}>
            <a href={v.whatsOn} target="_blank" rel="noopener noreferrer" className="chip !gap-1 !px-3.5 !text-sm">
              {v.short} <Out width={15} height={15} className="text-muted" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
