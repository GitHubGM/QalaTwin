import type { SVGProps } from 'react';

const paths = {
  expand: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  shrink: 'M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4',
  junction: 'M9 3h6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M12 7h.01 M12 11h.01 M12 15h.01 M12 19v3 M4 6l3 2 M17 8l3-2 M4 12l3 2 M17 14l3-2',
  map: 'm3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2z M9 3v15 M15 6v15',
  pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0z M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0z',
  book: 'M3 5c4-1.5 6-1.5 9 1 3-2.5 5-2.5 9-1v14c-4-1.5-6-1.5-9 1-3-2.5-5-2.5-9-1z M12 6v14',
  print: 'M7 8V3h10v5 M7 17H4a1 1 0 0 1-1-1v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-3 M7 14h10v7H7z M17 12h1',
  transport: 'M4 15V8c0-3 3-4 8-4s8 1 8 4v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z M4 11h16 M8 15h.01 M16 15h.01 M7 18v2 M17 18v2',
  water: 'M12 2S5 10 5 15a7 7 0 0 0 14 0c0-5-7-13-7-13z M8 15a4 4 0 0 0 3 4',
  electricity: 'm13 2-9 12h7l-1 8 10-13h-7z',
  residential: 'M3 21h18 M5 20V4h10v16 M15 10h4v10 M8 7h1 M11 7h1 M8 10h1 M11 10h1 M8 13h1 M11 13h1 M9 20v-4h2v4',
  school: 'M2 21h20 M4 20V10l8-6 8 6v10 M8 16h1 M15 16h1 M10 21v-4h4v4 M12 2v2 M13.5 11a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0z',
  mall: 'M3 9l2-5h14l2 5 M3 9h18v2a2 2 0 0 1-4 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2 2 0 0 1-4 0z M5 13v7h14v-7 M9 20v-5h5v5',
  layers: 'm12 3 10 5-10 5L2 8z M2 12l10 5 10-5 M2 16l10 5 10-5',
  sliders: 'M4 6h5 M13 6h7 M4 12h9 M17 12h3 M4 18h2 M10 18h10 M9 3v6 M13 9v6 M6 15v6',
  arrow: 'M4 12h15 M13 6l6 6-6 6',
  down: 'm6 9 6 6 6-6',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0z M12 11v5 M12 7.5h.01',
  spark: 'm12 3 2.3 6.7L21 12l-6.7 2.3L12 21l-2.3-6.7L3 12l6.7-2.3z M20 2v4 M18 4h4',
  plus: 'M12 5v14 M5 12h14',
  minus: 'M5 12h14',
  play: 'M7 4.5v15l12-7.5z',
  pause: 'M8 5v14 M16 5v14',
  sun: 'M12 3v2 M12 19v2 M3 12h2 M19 12h2 M5.6 5.6l1.4 1.4 M17 17l1.4 1.4 M5.6 18.4 7 17 M17 7l1.4-1.4 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  mic: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z M5 11a7 7 0 0 0 14 0 M12 18v3',
  file: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5 M9 13h6 M9 17h4',
  cube: 'm12 3 8 4.5v9L12 21l-8-4.5v-9z M12 12l8-4.5 M12 12v9 M12 12 4 7.5',
  close: 'm6 6 12 12 M18 6 6 18',
  bars: 'M4 20h16 M6 16v-4 M12 16V4 M18 16V8',
  list: 'M8 6h13 M8 12h13 M8 18h13 M3 6h.01 M3 12h.01 M3 18h.01',
  retry: 'M21 6v5h-5 M3 18v-5h5 M5 8a8 8 0 0 1 13-3l3 5 M3 14l3 5a8 8 0 0 0 13-3',
  cursor: 'm4 3 5 16 3-6 6-3z',
  person: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0z M4 21v-2a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7v2',
  target: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0z M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0z M12 12h.01',
  chart: 'M3 3v17h18 M6 15l4-5 4 2 5-7',
  alert: 'm12 3 10 17H2z M12 9v5 M12 17h.01',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0z M2 12h20 M12 2c5 6 5 14 0 20-5-6-5-14 0-20z',
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 18, ...rest }: SVGProps<SVGSVGElement> & { name: IconName; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" {...rest}><path d={paths[name]} /></svg>;
}

export function BrandMark() {
  return <svg aria-hidden="true" className="brand-mark" width="41" height="41" viewBox="0 0 40 40" fill="none"><rect width="40" height="40" rx="10" fill="#B7F1C6"/><g stroke="#153E34" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"><path d="m7 24 13-7 13 7-13 7z" fill="#80C79C"/><path d="m7 19 13-7 13 7-13 7z" fill="#B7F1C6"/><path d="m7 14 13-7 13 7-13 7z" fill="#D7FFE1"/><path d="m14 10.5 7 4 6.5-3.5 M16 18.8l5-4.3"/></g></svg>;
}
