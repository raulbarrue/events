import type { Genre } from "./schema.js";

export interface Venue {
  id: string;
  name: string;
  short: string;
  area: string; // neighbourhood shown in UI
  address: string;
  lat: number;
  lng: number;
  url: string;
  genres: Genre[];
  tier: "major" | "independent";
  /** Venue's own What's On page. */
  whatsOn: string;
  /** Not yet covered automatically (site blocks automated requests): UI links straight to whatsOn. */
  notCovered?: true;
  /** Shown on the venue page when only part of its programme is listed. */
  coverageNote?: string;
}

export const VENUES: Venue[] = [
  { id: "roh", name: "Royal Opera House (Royal Ballet and Opera)", short: "Royal Opera House", area: "Covent Garden", address: "Bow St, London WC2E 9DD", lat: 51.5129, lng: -0.1222, url: "https://www.rbo.org.uk", genres: ["opera", "ballet"], tier: "major", whatsOn: "https://www.rbo.org.uk/tickets-and-events" },
  { id: "coliseum", name: "London Coliseum (ENO & English National Ballet)", short: "London Coliseum", area: "Covent Garden", address: "St Martin's Ln, London WC2N 4ES", lat: 51.5099, lng: -0.1265, url: "https://www.londoncoliseum.org", genres: ["opera", "ballet"], tier: "major", whatsOn: "https://www.eno.org/whats-on/" },
  { id: "sadlers-wells", name: "Sadler's Wells", short: "Sadler's Wells", area: "Islington", address: "Rosebery Ave, London EC1R 4TN", lat: 51.5292, lng: -0.1061, url: "https://www.sadlerswells.com", genres: ["dance", "ballet"], tier: "major", whatsOn: "https://www.sadlerswells.com/whats-on/" },
  { id: "the-place", name: "The Place", short: "The Place", area: "Euston", address: "17 Duke's Rd, London WC1H 9PY", lat: 51.5272, lng: -0.1296, url: "https://www.theplace.org.uk", genres: ["dance"], tier: "independent", whatsOn: "https://www.theplace.org.uk/whats-on", notCovered: true },
  { id: "southbank", name: "Southbank Centre", short: "Southbank Centre", area: "South Bank", address: "Belvedere Rd, London SE1 8XX", lat: 51.5060, lng: -0.1166, url: "https://www.southbankcentre.co.uk", genres: ["classical", "dance", "opera"], tier: "major", whatsOn: "https://www.southbankcentre.co.uk/whats-on/", coverageNote: "Listed here: concerts by the resident London Philharmonic, Philharmonia and Orchestra of the Age of Enlightenment. Visiting orchestras, dance and everything else are on Southbank's own site." },
  { id: "barbican", name: "Barbican", short: "Barbican", area: "City", address: "Silk St, London EC2Y 8DS", lat: 51.5202, lng: -0.0938, url: "https://www.barbican.org.uk", genres: ["classical", "theatre", "dance", "opera"], tier: "major", whatsOn: "https://www.barbican.org.uk/whats-on" },
  { id: "lso-st-lukes", name: "LSO St Luke's", short: "LSO St Luke's", area: "Old Street", address: "161 Old St, London EC1V 9NG", lat: 51.5253, lng: -0.0927, url: "https://www.lso.co.uk", genres: ["classical"], tier: "major", whatsOn: "https://www.lso.co.uk/whats-on/" },
  { id: "wigmore-hall", name: "Wigmore Hall", short: "Wigmore Hall", area: "Marylebone", address: "36 Wigmore St, London W1U 2BP", lat: 51.5160, lng: -0.1491, url: "https://www.wigmore-hall.org.uk", genres: ["classical"], tier: "major", whatsOn: "https://www.wigmore-hall.org.uk/whats-on", notCovered: true },
  { id: "royal-albert-hall", name: "Royal Albert Hall", short: "Royal Albert Hall", area: "South Kensington", address: "Kensington Gore, London SW7 2AP", lat: 51.5009, lng: -0.1774, url: "https://www.royalalberthall.com", genres: ["classical", "ballet", "opera"], tier: "major", whatsOn: "https://www.royalalberthall.com/events/", notCovered: true },
  { id: "kings-place", name: "Kings Place", short: "Kings Place", area: "King's Cross", address: "90 York Way, London N1 9AG", lat: 51.5349, lng: -0.1220, url: "https://www.kingsplace.co.uk", genres: ["classical"], tier: "major", whatsOn: "https://www.kingsplace.co.uk/whats-on/", notCovered: true },
  { id: "cadogan-hall", name: "Cadogan Hall", short: "Cadogan Hall", area: "Chelsea", address: "5 Sloane Terrace, London SW1X 9DQ", lat: 51.4946, lng: -0.1581, url: "https://cadoganhall.com", genres: ["classical"], tier: "major", whatsOn: "https://cadoganhall.com/whats-on/" },
  { id: "national-theatre", name: "National Theatre", short: "National Theatre", area: "South Bank", address: "Upper Ground, London SE1 9PX", lat: 51.5070, lng: -0.1141, url: "https://www.nationaltheatre.org.uk", genres: ["theatre"], tier: "major", whatsOn: "https://www.nationaltheatre.org.uk/whats-on/", notCovered: true },
  { id: "old-vic", name: "The Old Vic", short: "Old Vic", area: "Waterloo", address: "The Cut, London SE1 8NB", lat: 51.5020, lng: -0.1094, url: "https://www.oldvictheatre.com", genres: ["theatre"], tier: "major", whatsOn: "https://www.oldvictheatre.com/stage/" },
  { id: "young-vic", name: "Young Vic", short: "Young Vic", area: "Waterloo", address: "66 The Cut, London SE1 8LZ", lat: 51.5026, lng: -0.1081, url: "https://www.youngvic.org", genres: ["theatre"], tier: "major", whatsOn: "https://www.youngvic.org/whats-on", notCovered: true },
  { id: "almeida", name: "Almeida Theatre", short: "Almeida", area: "Islington", address: "Almeida St, London N1 1TA", lat: 51.5390, lng: -0.1028, url: "https://almeida.co.uk", genres: ["theatre"], tier: "major", whatsOn: "https://almeida.co.uk/whats-on/" },
  { id: "donmar", name: "Donmar Warehouse", short: "Donmar", area: "Covent Garden", address: "41 Earlham St, London WC2H 9LX", lat: 51.5138, lng: -0.1265, url: "https://www.donmarwarehouse.com", genres: ["theatre"], tier: "major", whatsOn: "https://www.donmarwarehouse.com/whats-on", notCovered: true },
  { id: "royal-court", name: "Royal Court Theatre", short: "Royal Court", area: "Sloane Square", address: "Sloane Square, London SW1W 8AS", lat: 51.4924, lng: -0.1567, url: "https://royalcourttheatre.com", genres: ["theatre"], tier: "major", whatsOn: "https://royalcourttheatre.com/whats-on/", notCovered: true },
  { id: "bridge", name: "Bridge Theatre", short: "Bridge Theatre", area: "Tower Bridge", address: "3 Potters Fields Park, London SE1 2SG", lat: 51.5042, lng: -0.0786, url: "https://bridgetheatre.co.uk", genres: ["theatre"], tier: "major", whatsOn: "https://www.bridgetheatre.co.uk/whats-on/" },
  { id: "globe", name: "Shakespeare's Globe", short: "Globe", area: "Bankside", address: "21 New Globe Walk, London SE1 9DT", lat: 51.5081, lng: -0.0972, url: "https://www.shakespearesglobe.com", genres: ["theatre"], tier: "major", whatsOn: "https://www.shakespearesglobe.com/whats-on/" },
  { id: "wiltons", name: "Wilton's Music Hall", short: "Wilton's", area: "Whitechapel", address: "1 Graces Alley, London E1 8JB", lat: 51.5103, lng: -0.0679, url: "https://www.wiltons.org.uk", genres: ["theatre", "classical", "opera"], tier: "independent", whatsOn: "https://www.wiltons.org.uk/whatson" },
  { id: "cockpit", name: "The Cockpit", short: "The Cockpit", area: "Marylebone", address: "Gateforth St, London NW8 8EH", lat: 51.5242, lng: -0.1689, url: "https://www.thecockpit.org.uk", genres: ["theatre", "opera"], tier: "independent", whatsOn: "https://www.thecockpit.org.uk/whats-on" },
];
