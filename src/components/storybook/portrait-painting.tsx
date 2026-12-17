import s from "./portrait-painting.module.css";

const strokes = [
  { color: "#ef5940", path: "M15 74a35 35 0 0 1 70 0", start: 0.02, end: 0.32 },
  { color: "#ffba2d", path: "M74 74a24 24 0 0 0-48 0", start: 0.34, end: 0.56 },
  { color: "#28ac9c", path: "M37 74a13 13 0 0 1 26 0", start: 0.58, end: 0.74 },
];

// Each brush tip and the stroke it reveals share a path and a clock.
export function PortraitPainting() {
  return (
    <svg className={s.painting} viewBox="0 0 100 100" aria-hidden="true">
      <rect width="100" height="100" fill="#e0f2fb" />
      <path d="M0 26Q20 17 44 23T100 16V100H0Z" fill="#f1faff" />
      <path d="M0 83Q38 79 67 85T100 75V100H0Z" fill="#d3edf8" />
      {strokes.map(({ color, path, start, end }) => (
        <g key={color} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round">
          <path d={path} className={s.still} />
          <path d={path} pathLength="1" strokeDasharray="1 1" className={s.stroke}>
            <animate
              attributeName="stroke-dashoffset"
              dur="4s"
              repeatCount="indefinite"
              keyTimes={`0;${start};${end};1`}
              values="1;1;0;0"
            />
            <animate
              attributeName="opacity"
              dur="4s"
              repeatCount="indefinite"
              keyTimes={`0;${start};${start + 0.01};.91;1`}
              values="0;0;1;1;0"
            />
          </path>
        </g>
      ))}
      <g fill="#fff" stroke="#b8dbe9" strokeWidth="1.2">
        <path d="M6 83Q-1 76 8 72Q10 60 21 66Q30 59 33 73Q44 77 36 83Q23 88 6 83Z" />
        <path d="M64 83Q56 76 67 72Q70 57 80 65Q91 59 92 73Q101 78 93 84Q76 88 64 83Z" />
      </g>
      <g fill="#ffac18">
        <path className={s.glint} d="M22 19Q23 29 32 30Q23 31 22 41Q20 31 12 30Q20 28 22 19" />
        <path className={s.glint} d="M80 25Q81 32 87 33Q81 34 80 41Q79 34 73 33Q79 32 80 25" />
      </g>
      {strokes.map(({ color, path, start, end }) => (
        <g key={path} className={s.brush} opacity="0">
          <animateMotion
            path={path}
            dur="4s"
            repeatCount="indefinite"
            calcMode="linear"
            keyTimes={`0;${start};${end};1`}
            keyPoints="0;0;1;1"
          />
          <animate
            attributeName="opacity"
            dur="4s"
            repeatCount="indefinite"
            keyTimes={`0;${start};${start + 0.01};${end - 0.01};${end};1`}
            values="0;0;1;1;0;0"
          />
          <g transform="rotate(24)">
            <path
              d="M-3-14L-2-39Q0-44 3-39L4-14Z"
              fill="#285785"
              stroke="#193659"
              strokeWidth="1.4"
            />
            <path d="M-4-18H4L5-10H-4Z" fill="#ffc14a" stroke="#723914" strokeWidth="1.1" />
            <path d="M-4-10Q-7-5 0 0Q8-4 5-10Z" fill={color} stroke="#693b28" strokeWidth="1.2" />
            <path d="M1-37V-22M-2-15H2" stroke="#fff6d9" strokeLinecap="round" strokeWidth="1.4" />
          </g>
        </g>
      ))}
    </svg>
  );
}
