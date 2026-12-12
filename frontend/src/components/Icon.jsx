const paths = {
  mail: 'M3 5h18v14H3z M3 6l9 7 9-7',
  inbox: 'M3 13l3-9h12l3 9v6H3z M3 13h5l2 3h4l2-3h5',
  send: 'M21 3L3 10l7 3 3 8z M10 13l11-10',
  compose: 'M13 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8 M10 14l1-4 8-8 3 3-8 8z',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0z M15 15l6 6',
  refresh: 'M3.5 10A8.5 8.5 0 0 1 18 6l2.5 3 M20.5 4v5h-5 M20.5 14A8.5 8.5 0 0 1 6 18l-2.5-3 M3.5 20v-5h5',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2',
  logout: 'M10 4H4v16h6 M9 12h12 M16 7l5 5-5 5',
  tasks: 'M3 6l2 2 3-4 M11 6h10 M3 13l2 2 3-4 M11 13h10 M4 20h3 M11 20h10',
  assistant: 'M4 4h16v12H9l-5 4z M8 8h8 M8 12h5',
  close: 'M6 6l12 12 M18 6L6 18',
  trash: 'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',
  back: 'M10 5l-7 7 7 7 M3 12h18',
  attachment: 'M8 13l7-7a3 3 0 0 1 4.2 4.2l-9 9a5 5 0 0 1-7.1-7.1l9.5-9.5 M6.8 15l8.9-8.9',
  reply: 'M9 5l-6 6 6 6 M3 11h9a8 8 0 0 1 8 8v1',
  check: 'M4 12l5 5L20 6',
  menu: 'M3 6h18 M3 12h18 M3 18h18',
  filter: 'M3 6h18 M6 12h12 M9 18h6',
  chevronDown: 'M5 9l7 7 7-7',
  chevronRight: 'M9 5l7 7-7 7',
  more: 'M4 12h.5 M11.7 12h.5 M19 12h.5',
  file: 'M5 3h9l5 5v13H5z M14 3v5h5 M8 13h8 M8 17h5',
  mic: 'M9 6a3 3 0 0 1 6 0v5a3 3 0 1 1-6 0z M5 11a7 7 0 1 0 14 0 M12 18v4 M9 22h6',
  volume: 'M3 9h4l5-4v14l-5-4H3z M15 8a6 6 0 0 1 0 8 M18 5a10 10 0 0 1 0 14',
  edit: 'M3 21l1-5L17 3l4 4L8 20z M14 6l4 4',
  plus: 'M12 4v16 M4 12h16',
  calendar: 'M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18',
  archive: 'M3 3h18v5H3z M5 8v12h14V8 M9 12h6',
  star: 'M12 3l2.8 5.8 6.3.9-4.6 4.5 1.1 6.3-5.6-3-5.6 3 1.1-6.3-4.6-4.5 6.3-.9z',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M12 7v5l3 2',
  settings: 'M4 6h7 M15 6h5 M4 12h2 M10 12h10 M4 18h10 M18 18h2 M13 3v6 M8 9v6 M16 15v6',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  eyeOff: 'M3 3l18 18 M9 5.5A13 13 0 0 1 12 5c6.5 0 10 7 10 7a19 19 0 0 1-3 4 M6 7a20 20 0 0 0-4 5s3.5 7 10 7c1.5 0 3-.4 4.3-1',
  shield: 'M12 2l8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5z M8 11l3 3 5-5',
  key: 'M12 9a5 5 0 1 1-10 0 5 5 0 0 1 10 0z M11 12l8 8h3v-3h-3v-3h-3',
};

export default function Icon({ name, size = 20, className = '' }) {
  if (!paths[name]) return null;
  return (
    <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round"
      strokeLinejoin="round" className={className}>
      <path d={paths[name]} />
    </svg>
  );
}
