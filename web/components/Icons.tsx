import type { SVGProps } from "react";

const make = (d: React.ReactNode) =>
  function Icon(p: SVGProps<SVGSVGElement>) {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
        {d}
      </svg>
    );
  };

export const Heart = make(<path d="M12 20s-7.5-4.6-9-9.3C2 7.4 4.2 4.5 7.3 4.5c2 0 3.6 1.1 4.7 2.8 1.1-1.7 2.7-2.8 4.7-2.8 3.1 0 5.3 2.9 4.3 6.2-1.5 4.7-9 9.3-9 9.3z" />);
export const Sliders = make(<><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></>);
export const Calendar = make(<><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>);
export const CalendarPlus = make(<><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4M12 12.5v5M9.5 15h5" /></>);
export const Bell = make(<><path d="M6 9a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 14 6 9z" /><path d="M10 19a2 2 0 0 0 4 0" /></>);
export const Share = make(<><path d="M12 15V4M8 7.5 12 3.5l4 4" /><path d="M6 11H5v9h14v-9h-1" /></>);
export const Pin = make(<><path d="M12 21s7-6.1 7-11a7 7 0 0 0-14 0c0 4.9 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></>);
export const Clock = make(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>);
export const Ticket = make(<path d="M3.5 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v2h17v-2a2 2 0 0 1 0-4 2 2 0 0 1 0-4V6h-17zM14 6v2M14 11v2M14 16v2" />);
export const Back = make(<path d="M15 5l-7 7 7 7" />);
export const Close = make(<path d="M6 6l12 12M18 6 6 18" />);
export const Out = make(<path d="M8 16 16 8M9 8h7v7" />);
