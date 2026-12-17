import type { StoryPreferences } from "../../../../convex/lib/storyPreferences";
import { Icon } from "./icons";
import s from "./studio.module.css";

export type Choices = {
  characters: { name: string; illustrationNotes?: string }[];
  setting: { timeOfDay?: string; season?: string };
  preferences: Pick<
    StoryPreferences,
    | "age"
    | "genres"
    | "goals"
    | "moods"
    | "places"
    | "details"
    | "dedication"
    | "voice"
    | "reader"
    | "visualDetails"
  >;
  artStyle: string;
};

export function StoryChoices({ choices }: { choices: Choices }) {
  const { preferences: p, characters, setting, artStyle } = choices;
  const rows = [
    ["Characters", characters.map((c) => c.name).join(", ")],
    ["Book type", p.genres.join(", ")],
    ["Setting", [...p.places, setting.timeOfDay, setting.season].filter(Boolean).join(" · ")],
    ["Goals", p.goals.join(", ")],
    ["Mood", p.moods.join(", ")],
    ["Reading", [`Age ${p.age}`, p.reader, p.voice].join(" · ")],
    ["Art style", artStyle],
    ["Story details", p.details],
    ["Photo details", p.visualDetails?.join(", ")],
  ];
  return (
    <details className={s.choices}>
      <summary>
        <Icon name="book" size={19} />
        Your story choices
        <span>
          {p.genres[0]} · {p.moods[0]} · Age {p.age}
        </span>
      </summary>
      <dl>
        {rows.map(
          ([name, value]) =>
            value && (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ),
        )}
      </dl>
    </details>
  );
}
