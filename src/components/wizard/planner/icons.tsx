const paths = {
  down: "m5 9 7 7 7-7",
  undo: "M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2",
  redo: "m15 5 6 6-6 6m6-6H10a6 6 0 0 0-6 6v2",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2",
  zoom: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6M10 7v6m-3-3h6",
  brush: "M9 13 19 3q2-2 3 0 0 1-1 2L12 16M9 13q-4 0-4 4 0 2-3 3 9 2 10-4l-3-3Z",
  next: "M4 12h16m-7-7 7 7-7 7",
  back: "M20 12H4m7-7-7 7 7 7",
  check: "M5 12l4 4L19 6",
  plus: "M5 12h14M12 5v14",
  close: "M6 6l12 12M18 6 6 18",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9.5 9a2.6 2.6 0 1 1 4 2.2c-1.2.8-1.5 1-1.5 2.3M12 17h.01",
  edit: "m15 5 4 4M4 20l5-1L20 8a2.83 2.83 0 1 0-4-4L5 15z",
  save: "M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1Z",
  shuffle:
    "M3 6h2.5c4.5 0 8 12 12 12H21m-3-3 3 3-3 3M3 18h2c2.1 0 3.5-2 5-4.2M14 9c1.3-2 2.3-3 4-3h3m-3-3 3 3-3 3",
  magic: "m3 18 11-11 3 3L6 21zM11 10l3 3M6 2v6M3 5h6m9 8v8m-4-4h8M20 2v4m-2-2h4",
  camera:
    "M3 7h4l2-3h6l2 3h4a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Zm13 6a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z",
  heart: "M20 5c-2.4-2.3-6.2-1.8-8 1.5C10 3.2 6.4 2.7 4 5c-4 4 0 10 8 16 8-6 12-12 8-16Z",
  sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1m-1 6a5 5 0 1 1-10 0 5 5 0 1 1 10 0Z",
  moon: "M20.5 14a9 9 0 0 1-10-11A9.2 9.2 0 1 0 20.5 14Z",
  bolt: "M14 2 4 14h7l-1 8 10-12h-7z",
  star: "M12 2 15 9l7 .5-5.5 5 2 7L12 18l-6.5 3.5 2-7-5.5-5L9 9z",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6",
  wink: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 14q5 7 10 0M9 9h.01M14 10l1.5-1 1.5 1",
  key: "M14 3a6 6 0 1 1-2 11L5 21H2v-4l2-2h3v-3l2-2a6 6 0 0 1 5-7ZM16 7h.01",
  cloud: "M7 19h11a4.5 4.5 0 0 0 0-9 6.5 6.5 0 0 0-13 1 4.1 4.1 0 0 0 2 8Z",
  smile: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM8 14q4 5 8 0M9 9h.01M15 9h.01",
};

export function Icon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.1}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function Sparkles() {
  return (
    <svg aria-hidden="true" viewBox="0 0 52 52" fill="currentColor">
      <path d="M23 4q3 19 19 21-16 4-19 22Q19 29 3 25 20 22 23 4Z" />
      <path d="M42 0q1 8 9 10-8 1-9 10-2-9-10-10 8-2 10-10ZM9 36q1 6 7 7-6 1-7 8-1-7-7-8 6-1 7-7Z" />
    </svg>
  );
}
