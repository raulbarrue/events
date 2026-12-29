// Reader for a saved Wigmore Hall "What's on" page (inbox/wigmore-hall*.html), scrolled to the end.
// Listings come from the HTML cards: the embedded JSON (#props) only holds the first 12, so it is used for images alone.
// Classical only: talks, workshops, classes, tours, rehearsals, schools concerts, book launches, jazz and world music are skipped.
import type { Event } from "../schema.js";
import type { SavedReader } from "../saved.js";
import { makeId, cleanText, parsePrice, toLondonIso, finalise } from "../lib/util.js";

const BASE = "https://www.wigmore-hall.org.uk";

const NOT_A_CONCERT = /\b(pre-concert talk|a talk (with|from)|in conversation:|with dr\b|book launch|masterclass|workshop|chamber tots|backstage tour|open rehearsal|schools concert)/i;
// Jazz and world-music bookings are not labelled on the cards, so they are listed by act.
const OTHER_MUSIC = /\b(brad mehldau|emmet cohen|jakob bro|ambrose akinmusire|sitar|tabla|talking drum|haitian traditions|ramal ensemble|between worlds|black harmony)\b/i;

/** Image URLs for the cards in the embedded JSON; the <img> tags in a saved page point at local files. */
function images($: Parameters<SavedReader>[1]): Map<string, string> {
  const out = new Map<string, string>();
  try {
    const data = JSON.parse($("script#props").text().replace(/<\\!/g, "<!"));
    for (const { node } of data.data.page.items.edges) {
      const src = node.listingImage?.x2 ?? node.listingImage?.src;
      if (src) out.set(node.url, src);
    }
  } catch { /* images are optional */ }
  return out;
}

const read: SavedReader = (_html, $) => {
  const image = images($);
  const out: Event[] = [];
  $("article").each((_, el) => {
    const card = $(el);
    const link = card.find("a.expand-interaction__action").attr("href");
    const heading = card.find(".performance-title");
    const title = cleanText(heading.text(), 200);
    const when = card.find("time").attr("datetime"); // UTC
    if (!link || !title || !when) return;
    const url = new URL(link, BASE);
    const subtitle = cleanText(card.find(".area-b > div.type-style-5").text(), 200);
    const text = `${title} | ${subtitle}`;
    if (NOT_A_CONCERT.test(text) || OTHER_MUSIC.test(text)) return;
    // Performers are "Name <sub>instrument</sub>; …"
    const people = heading.find("sub").length
      ? title.split(";").map((p) => p.replace(/(?:[\s,]+(?:[a-z][a-z’'-]*|\(as [^)]*\)))+$/, "").trim()).filter(Boolean).slice(0, 8)
      : [];
    const tags: string[] = [];
    if (/family concert|for crying out loud/i.test(title)) tags.push("family");
    if (/imagine series/i.test(title)) tags.push("relaxed");
    const slug = url.pathname.split("/").filter(Boolean).at(-1)!;
    const e = finalise({
      id: makeId("wigmore-hall", slug), venueId: "wigmore-hall", title, subtitle: subtitle || undefined,
      genre: "classical", description: "", image: image.get(url.pathname), url: url.href,
      performances: [{ start: toLondonIso(when) }], people, tags,
      ...parsePrice(card.find(".area-d").text()),
    });
    if (e) out.push(e);
  });
  return out;
};
export default read;
