import { VENUES } from "../../scrapers/venues";
import type { Venue } from "./types";

export { VENUES };
const byId = new Map(VENUES.map((v) => [v.id, v]));

export function getVenue(id: string): Venue {
  return byId.get(id) ?? { id, name: id, short: id, area: "London", address: "London", lat: 51.5, lng: -0.12, url: "", genres: [], tier: "major", whatsOn: "" };
}

export const mapsUrl = (v: Venue) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${v.name}, ${v.address}`)}`;
