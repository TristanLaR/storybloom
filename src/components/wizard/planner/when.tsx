import { useId } from "react";
import { Icon } from "./icons";
import type { Plan } from "./plan";
import s from "./planner.module.css";

const sky = [
  // sky, horizon, distant hills, near hills
  ["#5969af", "#ffd97c", "#677dab", "#306b79"],
  ["#f99293", "#fff4ad", "#cb8581", "#805875"],
  ["#69cbef", "#fff9c2", "#92c577", "#438b68"],
  ["#279adc", "#a3ecff", "#78b07a", "#28786a"],
  ["#ff7160", "#ffd16c", "#b8525c", "#67375b"],
  ["#664caa", "#ffaaa4", "#755087", "#463268"],
  ["#374dae", "#8495ef", "#3c4988", "#25295d"],
  ["#0e1d48", "#3953a4", "#222b64", "#121c48"],
];

function Sky({ index: i }: { index: number }) {
  const id = useId();
  const [top, light, far, near] = sky[i];
  const y = [26, 41, 24, 15, 37, 18, 20, 17][i];
  const x = [24, 33, 33, 45, 52, 57, 48, 40][i];
  return (
    <svg viewBox="0 0 80 56" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor={top} />
          <stop offset=".8" stopColor={light} />
        </linearGradient>
      </defs>
      <rect width="80" height="56" fill={`url(#${id})`} />
      {i === 0 && <path d="M80 0H40Q60 12 38 28T42 56H80Z" fill="#283876" />}
      {(!i || i >= 5) && (
        <g fill="#fff4bd">
          {[
            [13, 21],
            [24, 8],
            [68, 10],
            [62, 29],
            [31, 31],
            [8, 6],
            [74, 19],
            [38, 12],
          ].map(([cx, cy], j) =>
            !i && cx < 45 ? null : (
              <path
                key={j}
                transform={`translate(${cx} ${cy}) scale(${j % 3 === 0 ? 1 : 0.6})`}
                d="M0-4Q0 0 3 0Q0 0 0 4Q0 0-3 0Q0 0 0-4"
              />
            ),
          )}
          <path
            transform={i === 0 ? "translate(58 18)" : `translate(${x} ${y})`}
            d="M3-10A11 11 0 1 0 10 6Q-2 6 3-10"
          />
        </g>
      )}
      {i < 5 && (
        <g transform={`translate(${x} ${y})`}>
          <circle r="19" fill="#fff88e" opacity=".25" />
          <circle
            r={i === 1 || i === 4 ? 15 : 10}
            fill={i === 1 || i === 4 ? "#fffbe3" : "#ffd342"}
          />
          {Array.from({ length: 10 }, (_, r) => (
            <path key={r} d="M0 -13l1 -6 -2 1Z" fill="#fff19a" transform={`rotate(${r * 36})`} />
          ))}
        </g>
      )}
      {!!i && i < 6 && (
        <g fill="#fff" opacity=".77">
          <path d="M-4 26q4-5 10-3 5-11 12-2 6-2 11 5Z" />
          <path d="M51 32q4-4 10-4 4-9 11-1 6-2 12 5Z" />
        </g>
      )}
      <path d="M0 38Q19 34 40 41T80 36V56H0Z" fill={far} />
      <path d="M0 50Q17 51 41 44T80 43V56H0Z" fill={near} />
      <path d="M65 47h12l-4-6h2l-4-9-4 9h2ZM58 48h8l-4-10Z" fill={near} />
    </svg>
  );
}

const foliage = [
  ["#fd8ca1", "#ffbfd1", "#da607b", "#83c679"],
  ["#41a460", "#88c755", "#23724c", "#58ad62"],
  ["#f57722", "#ffbd41", "#c64b30", "#d99746"],
  ["#c3e5f7", "#fbfeff", "#92c0d9", "#fffefa"],
];
function Tree({ season, x, scale = 1 }: { season: number; x: number; scale?: number }) {
  const [mid, high, shadow] = foliage[season];
  return (
    <g transform={`translate(${x} 61) scale(${scale})`}>
      <path
        fill={shadow}
        d="M-21-25q-6-12 3-16-1-11 11-11 8-10 16-1 11-2 13 11 9 5 2 14 1 11-12 12Q-9-10-21-25Z"
      />
      <path
        fill={mid}
        d="M-21-25q-7-7-1-16-5-9 8-12 0-9 12-8 7-7 15 5 13 0 10 11 7 10-6 17-5 9-16 6-10 6-22-3Z"
      />
      <path fill={high} d="M-21-37q-10-9 6-16-1-7 10-8 8-6 13 0 9-2 9 7t-13 5q-3 10-11 6t-14 6Z" />
      <path fill="#83503d" d="M-4 1Q-1-8-2-20L-13-32-3-25 0-44 2-22 14-34Q6-22 2-18L4 0Z" />
      {[-14, 13, 7, -6, 17].map((cx, j) => (
        <circle
          key={j}
          cx={cx}
          cy={[-40, -39, -49, -52, -29][j]}
          r={season === 0 ? 2.3 : 1.7}
          fill={season === 1 ? "#ee5241" : season === 2 ? "#ffdd6a" : "#fff"}
        />
      ))}
    </g>
  );
}

function Season({ index: i }: { index: number }) {
  const id = useId();
  const color = i ? foliage[i - 1][3] : "#81bb72";
  return (
    <svg viewBox="0 0 136 74" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor={["#84d7f5", "#a1daec", "#66cdf2", "#ffce90", "#8eb8ec"][i]} />
          <stop offset="1" stopColor="#fffbec" />
        </linearGradient>
      </defs>
      <rect width="136" height="74" fill={`url(#${id})`} />
      <circle cx="107" cy="18" r="10" fill={i === 4 ? "#fff" : "#ffe282"} />
      <path
        d="M-3 23q4-6 13-6Q17 2 26 15q11-2 14 8ZM84 34q6-6 11-5 7-10 14-1 9-1 12 6Z"
        fill="white"
        opacity=".84"
      />
      <path d="M0 48Q30 32 71 49T136 39V74H0Z" fill={i === 4 ? "#bfdced" : color} opacity=".7" />
      <path d="M0 62Q38 46 70 54T136 51V74H0Z" fill={color} />
      {i ? (
        <>
          <Tree season={i - 1} x={100} scale={0.55} />
          <Tree season={i - 1} x={56} />
        </>
      ) : (
        [0, 1, 2, 3].map((j) => <Tree key={j} x={19 + j * 33} season={j} scale={0.66} />)
      )}
      {Array.from({ length: 19 }, (_, j) => (
        <ellipse
          key={j}
          cx={(j * 47 + 9) % 132}
          cy={i === 4 ? (j * 29 + 7) % 63 : 55 + ((j * 7) % 18)}
          rx={i === 3 ? 3 : 1.7}
          ry="1.6"
          fill={i === 3 ? (j % 2 ? "#f86a18" : "#ffdb5c") : i === 4 || j % 2 ? "white" : "#ffcb38"}
        />
      ))}
    </svg>
  );
}

const choices = {
  time: ["", "Sunrise", "Morning", "Afternoon", "Sunset", "Twilight", "Night", "Midnight"],
  season: ["", "Spring", "Summer", "Fall", "Winter"],
};

export function SettingTime({
  plan,
  update,
}: {
  plan: Plan;
  update: (patch: Partial<Plan>) => void;
}) {
  const when = [plan.time, plan.season].filter(Boolean).join(" · ");
  return (
    <details
      className={s.when}
      onToggle={({ currentTarget }) => {
        if (currentTarget.open)
          currentTarget.scrollIntoView({ block: "nearest", behavior: "instant" });
      }}
    >
      <summary>
        <Icon name="sun" size={21} />
        <span>When does it happen?</span>
        <small>{when || "Optional"}</small>
        <Icon name="next" size={17} />
      </summary>
      {(["time", "season"] as const).map((key) => (
        <fieldset className={s.scenes} key={key} data-kind={key}>
          <legend>{key === "time" ? "Time of day" : "Season"}</legend>
          <div>
            {choices[key].map((value, index) => {
              const checked = plan[key] === value;
              return (
                <label key={value}>
                  <input
                    type="radio"
                    className="sr-only"
                    name={key}
                    value={value}
                    checked={checked}
                    onChange={() => update({ [key]: value })}
                  />
                  {key === "time" ? <Sky index={index} /> : <Season index={index} />}
                  <span>{value || (key === "time" ? "Any time" : "Any season")}</span>
                  {checked && (
                    <i>
                      <Icon name="check" size={13} />
                    </i>
                  )}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
    </details>
  );
}
