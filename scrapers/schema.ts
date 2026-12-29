import { z } from "zod";

/** The five art forms we cover. Every event gets exactly one primary genre. */
export const Genre = z.enum(["theatre", "opera", "ballet", "classical", "dance"]);
export type Genre = z.infer<typeof Genre>;

/** A single dated performance. `start` is ISO 8601 WITH Europe/London offset, e.g. 2027-01-14T19:30:00+00:00 */
export const Performance = z.object({
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?([+-]\d{2}:\d{2}|Z)$/),
  status: z.enum(["available", "limited", "soldout", "unknown"]).default("unknown"),
  note: z.string().optional(), // e.g. "Relaxed performance", "Captioned", "Matinee"
});
export type Performance = z.infer<typeof Performance>;

export const Event = z.object({
  /** Stable id: `${venueId}--${slug}` (lowercase, a-z0-9-). Same show across scrapes => same id. */
  id: z.string().regex(/^[a-z0-9-]+--[a-z0-9-]+$/),
  venueId: z.string(),
  title: z.string().min(1),
  /** Short secondary line, e.g. "Puccini" or "The Royal Ballet" or "Mahler Symphony No. 5" */
  subtitle: z.string().optional(),
  genre: Genre,
  /** Room inside the venue, e.g. "Linbury Theatre", "Lyttelton", "Milton Court" */
  space: z.string().optional(),
  /** Performing company / orchestra / ensemble */
  company: z.string().optional(),
  /** Key people: composer, choreographer, director, conductor, soloists, lead cast. Max ~8. */
  people: z.array(z.string()).max(12).default([]),
  /** 1–3 plain-text sentences from the venue's own blurb. No HTML. <= 600 chars. */
  description: z.string().max(800).default(""),
  image: z.string().url().optional(),
  /** Canonical event page on the venue's own site. REQUIRED. */
  url: z.string().url(),
  /** Individual performances, if the source exposes them. Prefer this. */
  performances: z.array(Performance).default([]),
  /** Run dates (YYYY-MM-DD). Always fill; derive from performances if needed. */
  runStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  runEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** true when the venue only gives a vague window (e.g. "Spring 2027"): runStart/runEnd are approximate, NOT nightly. */
  datesApproximate: z.boolean().optional(),
  priceMin: z.number().nonnegative().optional(), // GBP
  priceMax: z.number().nonnegative().optional(),
  durationMins: z.number().int().positive().optional(),
  /** ISO datetime when public booking opens, if not yet on sale */
  bookingOpens: z.string().optional(),
  tags: z.array(z.string()).default([]), // e.g. "family", "premiere", "new-production", "free"
});
export type Event = z.infer<typeof Event>;

export interface Scraper {
  venueId: string;
  /** Return every upcoming event the venue lists (aim: next ~6 months). Throw on total failure. */
  scrape(): Promise<Event[]>;
}
