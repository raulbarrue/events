import type { Event, Genre, Performance } from "../../scrapers/schema";

export type { Event, Genre, Performance };
export type { Venue } from "../../scrapers/venues";

export interface Dataset {
  generatedAt: string;
  sample?: boolean;
  events: Event[];
}
