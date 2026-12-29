// Writes fixtures/sample-events.json with dates relative to today (London). SAMPLE DATA ONLY.
import { writeFileSync } from "node:fs";

const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" });
const today = fmt.format(new Date());
const day = (n) => new Date(Date.parse(today + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);

/** London UTC offset on a given date at a given time. */
const offset = (date, time) => {
  const name = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", timeZoneName: "longOffset" })
    .formatToParts(new Date(`${date}T${time}:00Z`))
    .find((p) => p.type === "timeZoneName").value;
  return name.replace("GMT", "") || "+00:00";
};
const perf = (n, time, status = "available", note) => ({
  start: `${day(n)}T${time}:00${offset(day(n), time)}`, status, ...(note ? { note } : {}),
});
/** Performances every day in [from, to] (skipping every `skip`th) at the given times. */
const run = (from, to, times, skip = 0) => {
  const out = [];
  for (let n = from; n <= to; n++) {
    if (skip && n !== 0 && n !== 1 && ((n % skip) + skip) % skip === skip - 1) continue;
    for (const t of times) out.push(perf(n, t));
  }
  return out;
};

const urls = {
  roh: "https://www.roh.org.uk", coliseum: "https://www.londoncoliseum.org", "sadlers-wells": "https://www.sadlerswells.com",
  "the-place": "https://www.theplace.org.uk", southbank: "https://www.southbankcentre.co.uk", barbican: "https://www.barbican.org.uk",
  "wigmore-hall": "https://www.wigmore-hall.org.uk", "royal-albert-hall": "https://www.royalalberthall.com", "kings-place": "https://www.kingsplace.co.uk",
  "national-theatre": "https://www.nationaltheatre.org.uk", "old-vic": "https://www.oldvictheatre.com", almeida: "https://almeida.co.uk",
  donmar: "https://www.donmarwarehouse.com", globe: "https://www.shakespearesglobe.com", wiltons: "https://www.wiltons.org.uk",
  cockpit: "https://www.thecockpit.org.uk", "lso-st-lukes": "https://www.lso.co.uk", "royal-court": "https://royalcourttheatre.com",
  "cadogan-hall": "https://cadoganhall.com", bridge: "https://bridgetheatre.co.uk", "young-vic": "https://www.youngvic.org",
};

const events = [];
function ev(venueId, slug, genre, title, o) {
  const performances = o.performances ?? [];
  const dates = performances.map((p) => p.start.slice(0, 10)).sort();
  events.push({
    id: `${venueId}--${slug}`, venueId, genre, title, url: urls[venueId],
    people: [], tags: [], description: "Sample listing used for development. Not a real programme.",
    ...o,
    performances,
    runStart: o.runStart ?? dates[0], runEnd: o.runEnd ?? dates.at(-1),
  });
}

ev("roh", "la-boheme", "opera", "La bohème", { subtitle: "Puccini", company: "The Royal Opera", space: "Main Stage",
  people: ["Giacomo Puccini", "Richard Jones", "Sample Conductor"], priceMin: 15, priceMax: 240, durationMins: 140,
  description: "Sample description: young artists fall in love in a freezing Paris garret, in a warmly staged revival of Puccini's most beloved score.",
  performances: [perf(0, "19:30", "limited"), perf(3, "19:30"), perf(6, "14:00", "soldout"), perf(9, "19:30"), perf(14, "19:30")] });
ev("roh", "the-nutcracker", "ballet", "The Nutcracker", { subtitle: "The Royal Ballet", company: "The Royal Ballet", space: "Main Stage",
  people: ["Pyotr Ilyich Tchaikovsky", "Peter Wright"], priceMin: 12, priceMax: 165, durationMins: 135, tags: ["family"],
  performances: [perf(0, "14:00", "soldout", "Matinee"), perf(1, "19:00", "limited"), perf(2, "14:00"), perf(2, "19:00"), perf(4, "19:00"), perf(5, "14:00")] });
ev("roh", "festen", "opera", "Festen", { subtitle: "Mark-Anthony Turnage", company: "The Royal Opera", space: "Main Stage",
  priceMin: 18, priceMax: 180, bookingOpens: `${day(16)}T10:00:00+00:00`, tags: ["new-production"], performances: [perf(70, "19:30", "unknown"), perf(73, "19:30", "unknown"), perf(77, "19:30", "unknown")] });
ev("coliseum", "the-magic-flute", "opera", "The Magic Flute", { subtitle: "Mozart, sung in English", company: "English National Opera",
  people: ["Wolfgang Amadeus Mozart", "Simon McBurney"], priceMin: 10, priceMax: 150, durationMins: 170, performances: run(1, 12, ["19:00"], 2) });
ev("coliseum", "swan-lake", "ballet", "Swan Lake", { subtitle: "English National Ballet", company: "English National Ballet",
  priceMin: 25, priceMax: 135, durationMins: 165, performances: run(8, 19, ["19:30"], 6) });
ev("sadlers-wells", "matthew-bourne-the-red-shoes", "dance", "The Red Shoes", { subtitle: "Matthew Bourne's New Adventures", company: "New Adventures",
  people: ["Matthew Bourne", "Bernard Herrmann"], priceMin: 15, priceMax: 95, durationMins: 130, performances: [...run(0, 20, ["19:30"], 7), perf(1, "14:30"), perf(5, "14:30")] });
ev("sadlers-wells", "breakin-convention", "dance", "Breakin' Convention", { subtitle: "Hip hop dance theatre festival", space: "Lilian Baylis Studio",
  priceMin: 18, priceMax: 40, performances: [perf(4, "18:00"), perf(5, "17:00")] });
ev("the-place", "resolution", "dance", "Resolution", { subtitle: "New choreography, three works a night", space: "Robin Howard Dance Theatre",
  priceMin: 14, priceMax: 18, durationMins: 120, tags: ["premiere"], performances: run(9, 24, ["19:30"], 7) });
ev("southbank", "lpo-mahler-5", "classical", "Mahler's Fifth", { subtitle: "London Philharmonic Orchestra", company: "London Philharmonic Orchestra",
  space: "Royal Festival Hall", people: ["Gustav Mahler", "Edward Gardner"], priceMin: 16, priceMax: 68, durationMins: 110, performances: [perf(1, "19:30", "limited")] });
ev("southbank", "new-year-viennese-gala", "classical", "New Year Viennese Gala", { subtitle: "Waltzes and polkas by the Strauss family", space: "Royal Festival Hall",
  priceMin: 20, priceMax: 75, performances: [perf(0, "19:30")] });
ev("southbank", "winter-light", "dance", "Winter Light", { subtitle: "Contemporary dance on the riverside", space: "Queen Elizabeth Hall",
  priceMin: 0, priceMax: 0, tags: ["free", "family"], runStart: day(-6), runEnd: day(5) });
ev("barbican", "lso-rattle-sibelius", "classical", "Sibelius & Janáček", { subtitle: "London Symphony Orchestra", company: "London Symphony Orchestra",
  space: "Barbican Hall", people: ["Simon Rattle", "Jean Sibelius", "Leoš Janáček"], priceMin: 18, priceMax: 85, durationMins: 120, performances: [perf(2, "19:00"), perf(8, "19:00")] });
ev("barbican", "the-tempest", "theatre", "The Tempest", { subtitle: "Royal Shakespeare Company", company: "Royal Shakespeare Company", space: "Barbican Theatre",
  priceMin: 20, priceMax: 90, durationMins: 165, runStart: day(-20), runEnd: day(32) });
ev("wigmore-hall", "schubert-lieder", "classical", "Schubert: Winterreise", { subtitle: "Tenor and piano recital", people: ["Franz Schubert", "Sample Tenor", "Sample Pianist"],
  priceMin: 18, priceMax: 46, durationMins: 80, performances: [perf(0, "19:30")] });
ev("wigmore-hall", "lunchtime-quartet", "classical", "Lunchtime String Quartet", { subtitle: "Haydn and Shostakovich", priceMin: 16, priceMax: 16, durationMins: 60,
  performances: [perf(1, "13:00"), perf(6, "13:00")] });
ev("royal-albert-hall", "carmina-burana", "classical", "Carmina Burana", { subtitle: "Royal Philharmonic Orchestra", company: "Royal Philharmonic Orchestra",
  people: ["Carl Orff"], priceMin: 25, priceMax: 90, durationMins: 110, performances: [perf(4, "15:00"), perf(4, "19:30")] });
ev("kings-place", "bach-by-candlelight", "classical", "Bach by Candlelight", { subtitle: "Cello suites", space: "Hall One", priceMin: 22, priceMax: 39,
  performances: [perf(0, "18:30", "soldout"), perf(3, "18:30")] });
ev("lso-st-lukes", "strings-after-dark", "classical", "Strings After Dark", { subtitle: "LSO chamber ensemble", priceMin: 12, priceMax: 20,
  performances: [perf(10, "19:00")] });
ev("cadogan-hall", "vivaldi-four-seasons", "classical", "The Four Seasons", { subtitle: "Vivaldi by the English Chamber Orchestra", priceMin: 22, priceMax: 55,
  performances: [perf(3, "19:30", "limited")] });
ev("national-theatre", "the-importance-of-being-earnest", "theatre", "The Importance of Being Earnest", { subtitle: "Oscar Wilde", company: "National Theatre",
  space: "Lyttelton", people: ["Oscar Wilde", "Max Webster"], priceMin: 20, priceMax: 99, durationMins: 165,
  performances: [...run(0, 6, ["19:30"], 7), perf(0, "14:15", "limited"), perf(4, "14:15")] });
ev("national-theatre", "the-cherry-orchard", "theatre", "The Cherry Orchard", { subtitle: "Chekhov, in a new version", space: "Olivier",
  priceMin: 25, priceMax: 89, bookingOpens: `${day(9)}T12:00:00+00:00`, performances: [perf(55, "19:30", "unknown"), perf(56, "19:30", "unknown"), perf(57, "14:00", "unknown")] });
ev("old-vic", "a-christmas-carol", "theatre", "A Christmas Carol", { subtitle: "Dickens, adapted by Jack Thorne", people: ["Jack Thorne", "Matthew Warchus"],
  priceMin: 14, priceMax: 85, durationMins: 130, tags: ["family"], performances: [...run(-10, 5, ["19:30"], 7), perf(0, "13:30")] });
ev("almeida", "the-glass-house", "theatre", "The Glass House", { subtitle: "A new play (sample title)", priceMin: 12, priceMax: 52, durationMins: 100, tags: ["premiere", "new-production"],
  performances: run(5, 30, ["19:30"], 7) });
ev("donmar", "uncle-vanya", "theatre", "Uncle Vanya", { subtitle: "Chekhov", priceMin: 15, priceMax: 65, durationMins: 150, performances: run(-14, 3, ["19:30"], 7) });
ev("royal-court", "small-hours", "theatre", "Small Hours", { subtitle: "Jerwood Theatre Upstairs", priceMin: 15, priceMax: 30, runStart: day(-3), runEnd: day(20) });
ev("bridge", "into-the-wild-wood", "theatre", "Into the Wild Wood", { subtitle: "A promenade staging (sample title)", priceMin: 15, priceMax: 95, runStart: day(-30), runEnd: day(6) });
ev("young-vic", "night-shift", "theatre", "Night Shift", { subtitle: "Main House", priceMin: 12, priceMax: 45, runStart: day(-2), runEnd: day(40) });
ev("globe", "twelfth-night", "theatre", "Twelfth Night", { subtitle: "Candlelit in the Sam Wanamaker Playhouse", space: "Sam Wanamaker Playhouse",
  priceMin: 5, priceMax: 70, durationMins: 160, performances: run(0, 14, ["19:30"], 4) });
ev("wiltons", "the-box-of-delights", "theatre", "The Box of Delights", { subtitle: "A winter adventure", priceMin: 12, priceMax: 32, durationMins: 125, tags: ["family"],
  performances: [perf(0, "14:30"), perf(0, "19:30"), perf(1, "14:30"), perf(2, "19:30"), perf(3, "19:30")] });
ev("cockpit", "pocket-opera-don-giovanni", "opera", "Don Giovanni in the Round", { subtitle: "Pocket opera", priceMin: 16, priceMax: 24, durationMins: 120,
  performances: [perf(1, "19:00"), perf(2, "19:00"), perf(5, "15:00")] });
// Vague windows ("Spring 2027"): dates are approximate.
ev("national-theatre", "untitled-spring-play", "theatre", "The Long Table", { subtitle: "A new play, coming in spring (sample title)", space: "Dorfman",
  datesApproximate: true, runStart: day(75), runEnd: day(150) });
ev("sadlers-wells", "summer-commission", "dance", "New Commission", { subtitle: "Summer season (sample title)", datesApproximate: true, runStart: day(160), runEnd: day(220) });
ev("coliseum", "autumn-rigoletto", "opera", "Rigoletto", { subtitle: "Verdi, next season", company: "English National Opera", datesApproximate: true, runStart: day(270), runEnd: day(320) });

writeFileSync(new URL("../fixtures/sample-events.json", import.meta.url),
  JSON.stringify({ generatedAt: new Date().toISOString(), sample: true, events }, null, 2) + "\n");
console.log(`fixture: ${events.length} sample events`);
