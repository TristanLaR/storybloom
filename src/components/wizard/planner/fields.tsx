import Image from "next/image";
import { useId, useRef, useState, useEffect, type ReactNode } from "react";
import { SettingTime } from "./when";
import { AddCharacterButton } from "@/components/storybook/elements";
import { PhotoPicker, DetailPhotos, IllustrationDetails } from "./reference-photos";
import { Icon, Sparkles } from "./icons";
import {
  type Person,
  type Problem,
  type Plan,
  custom,
  genres,
  goals,
  moods,
  newPerson,
  settings,
  readers,
  styles,
  voices,
  toggleChoice,
} from "./plan";
import s from "./planner.module.css";

type Update = (patch: Partial<Plan>) => void;
type Props = { plan: Plan; update: Update; problem?: Problem };

// A new problem object also refocuses the message on repeated submits.
export function FieldError({
  problem,
  field,
  target,
}: {
  problem?: Problem;
  field: Problem["field"];
  target?: string;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const message = ref.current;
    if (!message) return;
    const input = target
      ? document.getElementById(target)
      : message.parentElement?.querySelector<HTMLElement>("input:invalid, textarea:invalid");
    (input ?? message).focus({ preventScroll: true });
    message.scrollIntoView({ block: "center", behavior: "instant" });
  }, [problem, target]);
  if (problem?.field !== field) return null;
  return (
    <p className={s.fieldError} role="alert" tabIndex={-1} ref={ref}>
      {problem.message}
    </p>
  );
}

function Gallery({
  label,
  choices,
  selected,
  choose,
  sheet,
}: {
  label: string;
  choices: string[];
  selected: string[];
  choose: (choice: string) => void;
  sheet: "genre" | "style" | "world";
}) {
  return (
    <fieldset className={s.gallery}>
      <legend className="sr-only">{label}</legend>
      {choices.map((choice, index) => (
        <button
          key={choice}
          type="button"
          className={s.tile}
          data-multi={sheet !== "style"}
          aria-pressed={selected.includes(choice)}
          onClick={() => choose(choice)}
        >
          <Image
            width={716}
            height={354}
            unoptimized
            src={"/storybloom/wizard/" + sheet + "-" + index + ".webp"}
            alt=""
            preload={index === 0 && sheet === "genre"}
            loading={index === 0 && sheet === "genre" ? undefined : "eager"}
          />
          <span className={s.caption}>
            {choice}
            {sheet === "style" && choice === "Watercolor" && (
              <span className={s.popular}>
                <Icon name="star" size={14} /> Most popular
              </span>
            )}
            <span className={s.tick} aria-hidden="true">
              {selected.includes(choice) &&
                (sheet === "world" && selected.length > 1 ? (
                  selected.indexOf(choice) + 1
                ) : (
                  <Icon name="check" size={17} />
                ))}
            </span>
          </span>
        </button>
      ))}
    </fieldset>
  );
}

function MultiChoice({
  label,
  choices,
  selected,
  change,
  moodIcons,
  children,
}: {
  children?: ReactNode;
  label: string;
  choices: string[];
  selected: string[];
  change: (choices: string[]) => void;
  moodIcons?: boolean;
}) {
  const icons = [
    "smile",
    "moon",
    "bolt",
    "star",
    "heart",
    "sun",
    "search",
    "wink",
    "key",
    "cloud",
  ] as const;
  return (
    <fieldset className={s.pills}>
      <legend className="sr-only">{label}</legend>
      {choices.map((choice, index) => {
        const checked = selected.includes(choice);
        return (
          <label key={choice} className={s.pill} data-custom={choice === custom}>
            <input
              type="checkbox"
              className="sr-only"
              value={choice}
              checked={checked}
              onChange={() => change(toggleChoice(selected, choice))}
            />
            {checked ? (
              <Icon name="check" size={17} />
            ) : choice === custom ? (
              <Icon name="edit" size={17} />
            ) : moodIcons ? (
              <Icon name={icons[index]} size={17} />
            ) : (
              <span className={s.checkBox} aria-hidden="true" />
            )}
            {moodIcons && choice === custom ? "My own mood" : choice}
          </label>
        );
      })}
      {children}
    </fieldset>
  );
}

function SingleChoice({
  label,
  options,
  value,
  onChange,
  samples,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
  samples: string[];
}) {
  const name = useId();
  return (
    <fieldset className={s.writing}>
      <legend>{label}</legend>
      {options.map((option, i) => (
        <label key={option}>
          <input
            className="sr-only"
            type="radio"
            name={name}
            value={option}
            checked={value === option}
            onChange={() => onChange(option)}
          />
          <strong>
            {option}
            <span className={s.tick}>{value === option && <Icon name="check" size={15} />}</span>
          </strong>
          {options === readers ? <span>{samples[i]}</span> : <em>{samples[i]}</em>}
        </label>
      ))}
    </fieldset>
  );
}

function OwnChoice({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className={s.field}>
      {label}
      <input
        autoFocus
        required
        pattern=".*\S.*"
        maxLength={100}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function GalleryStep({
  plan,
  update,
  step,
  advance,
  problem,
}: Props & { step: number; advance: Update }) {
  if (step === 4) {
    return (
      <>
        <FieldError problem={problem} field="gallery" />
        <Gallery
          label="Illustration style"
          choices={styles}
          sheet="style"
          selected={[plan.style]}
          choose={(style) => advance({ style })}
        />
      </>
    );
  }
  const genre = step === 0;
  const value = genre ? plan.genres : plan.worlds;
  function select(choice: string) {
    const next = toggleChoice(value, choice);
    update(genre ? { genres: next } : { worlds: next });
  }
  return (
    <>
      <FieldError problem={problem} field="gallery" />
      <Gallery
        label={genre ? "Book type" : "Setting"}
        choices={genre ? genres : settings}
        sheet={genre ? "genre" : "world"}
        selected={value}
        choose={select}
      />
      <div className={s.extras}>
        <FieldError problem={problem} field="custom" />
        {value.includes(custom) ? (
          <div className={s.customChoice}>
            <OwnChoice
              label={genre ? "Your book type" : "Your setting"}
              placeholder={genre ? "A dinosaur fact book" : "Grandma’s kitchen on a snowy day"}
              value={genre ? plan.ownGenre : plan.ownWorld}
              onChange={(text) => update(genre ? { ownGenre: text } : { ownWorld: text })}
            />
            <button
              type="button"
              className={s.link}
              onClick={() => select(custom)}
              aria-label={genre ? "Remove custom book type" : "Remove custom setting"}
            >
              <Icon name="close" />
            </button>
          </div>
        ) : (
          <button type="button" className={s.link} onClick={() => select(custom)}>
            <Icon name="edit" size={18} />
            {genre ? "Write my own" : "Add your own place"}
          </button>
        )}
      </div>
      {!genre && <SettingTime plan={plan} update={update} />}
    </>
  );
}

export function CastStep({
  plan,
  update,
  problem,
  signedIn,
  paint,
  setPaint,
}: Props & { signedIn: boolean; paint: boolean; setPaint: (paint: boolean) => void }) {
  const { cast } = plan;
  const lastCharacter = useRef<HTMLInputElement>(null);

  function addCharacter() {
    update({ cast: [...cast, newPerson()] });
    requestAnimationFrame(() => lastCharacter.current?.focus());
  }

  return (
    <div className={s.narrow}>
      {cast.map((person, index) => {
        const main = index === 0;
        const toy = /\b(stuffed|stuffy|stuffie|plush|plushie|teddy bear)\b/i.test(
          person.relationship,
        );
        const hero = main || person.role === "main";
        const label = main ? "Hero" : `Character ${index + 1}`;
        const change = (patch: Partial<Person>) =>
          update({ cast: cast.map((c, i) => (i === index ? { ...c, ...patch } : c)) });
        return (
          <fieldset key={index} className={s.panel}>
            <legend className="sr-only">{label}</legend>
            {(!main || person.templateId) && (
              <div className={s.row}>
                <h2>{label}</h2>
                <button
                  type="button"
                  className={s.link}
                  onClick={() =>
                    update(
                      main
                        ? { cast: [newPerson("main"), ...cast.slice(1)], age: "", pronouns: "" }
                        : { cast: cast.filter((_, i) => i !== index) },
                    )
                  }
                >
                  <Icon name="close" size={16} />
                  Remove
                </button>
              </div>
            )}
            <div className={s.person}>
              <PhotoPicker person={person} change={change} label={label} solo={cast.length === 1} />
              <div className={s.personFields}>
                {!main && (
                  <fieldset className={s.roles}>
                    <legend>What’s their role?</legend>
                    {(["main", "supporting"] as const).map((role) => (
                      <label key={role}>
                        <input
                          type="radio"
                          name={"role-" + index}
                          value={role}
                          className="sr-only"
                          checked={person.role === role}
                          onChange={() => change({ role })}
                        />
                        <Icon name={role === "main" ? "star" : "heart"} size={19} />
                        {role === "main" ? "Hero" : "Companion"}
                        <span className={s.tick}>
                          {person.role === role && <Icon name="check" size={14} />}
                        </span>
                      </label>
                    ))}
                    <p>
                      {hero
                        ? "Shares the lead and helps shape the ending."
                        : "Joins the adventure and helps along the way."}
                    </p>
                  </fieldset>
                )}
                <FieldError problem={problem} field={`person-${index}`} />
                <label className={s.field}>
                  {main ? "Hero’s name or nickname" : "Character’s name or nickname"}
                  <input
                    ref={!main && index === cast.length - 1 ? lastCharacter : undefined}
                    value={person.name}
                    maxLength={40}
                    placeholder={main ? "Lennon" : toy ? "Bunny" : "Name or nickname"}
                    required
                    pattern=".*\S.*"
                    onChange={(e) => change({ name: e.target.value })}
                  />
                </label>
                {main && <FieldError problem={problem} field="age" />}
                {main ? (
                  <div className={s.pair}>
                    <label className={s.field}>
                      Reader’s age
                      <input
                        required
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={120}
                        step={1}
                        placeholder="Age in years"
                        value={plan.age}
                        onChange={(e) => update({ age: e.target.value })}
                      />
                    </label>
                    <label className={s.field}>
                      Hero’s pronouns
                      <select
                        value={plan.pronouns}
                        onChange={(e) => update({ pronouns: e.target.value })}
                      >
                        <option value="">Use name</option>
                        {["She / her", "He / him", "They / them"].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                ) : (
                  <label className={s.field}>
                    How do they know the hero? <span>(optional)</span>
                    <input
                      value={person.relationship}
                      maxLength={70}
                      placeholder="Best friend, little sister, pet, stuffed toy…"
                      onChange={(e) => change({ relationship: e.target.value })}
                    />
                  </label>
                )}
                {person.photo ? (
                  <label className={s.field}>
                    Who should we pick out of the photo? <span>(optional)</span>
                    <input
                      value={person.photoNotes ?? ""}
                      maxLength={160}
                      placeholder={
                        toy
                          ? "The stuffed bunny with a floppy left ear…"
                          : "The one in round glasses and a blue sweater…"
                      }
                      onChange={(e) => change({ photoNotes: e.target.value })}
                    />
                  </label>
                ) : (
                  <label className={s.field}>
                    What do they look like? <span>(optional)</span>
                    <textarea
                      value={person.appearance}
                      maxLength={400}
                      rows={2}
                      placeholder={
                        main
                          ? "Brown curls, freckles, round glasses…"
                          : toy
                            ? "A pink bunny with a floppy left ear…"
                            : "A little green dragon with silver wings…"
                      }
                      onChange={(e) => change({ appearance: e.target.value })}
                    />
                  </label>
                )}
                <IllustrationDetails
                  value={person.illustrationNotes}
                  hasPhotos={!!person.photo}
                  onChange={(illustrationNotes) => change({ illustrationNotes })}
                />
                <label className={s.field}>
                  {main ? "What makes them special?" : "A little about them"}
                  <textarea
                    value={person.description}
                    maxLength={500}
                    rows={2}
                    placeholder={
                      main
                        ? "Loves dinosaurs and always shares the last cookie…"
                        : toy
                          ? "Comes along on every trip and loves a cuddle…"
                          : "Sneezes bubbles when excited…"
                    }
                    onChange={(e) => change({ description: e.target.value })}
                  />
                </label>
              </div>
            </div>
          </fieldset>
        );
      })}
      {cast.length < 4 && (
        <div className={s.addCast}>
          <Sparkles />
          <AddCharacterButton id="add-character" onClick={addCharacter} />
          <Sparkles />
        </div>
      )}
      {process.env.NEXT_PUBLIC_CONVEX_URL && cast.some((p) => !p.templateId) && (
        <>
          <label className={s.keepCast}>
            <input
              type="checkbox"
              checked={plan.keepCharacters !== false}
              onChange={(e) => {
                setPaint(false);
                update({ keepCharacters: e.target.checked, pendingCharacters: false });
              }}
            />
            <span>
              {signedIn
                ? "Save new characters and photos to My characters"
                : "Save new characters when I sign in or sign up"}
            </span>
          </label>
          {signedIn &&
            plan.keepCharacters !== false &&
            cast.some(
              (p) =>
                !p.templateId && (p.photo || p.appearance.trim() || p.illustrationNotes?.trim()),
            ) && (
              <label className={s.keepCast}>
                <input
                  type="checkbox"
                  checked={paint}
                  onChange={(e) => setPaint(e.target.checked)}
                />
                <span>Paint portraits for my new characters</span>
              </label>
            )}
          {!signedIn && plan.keepCharacters !== false && (
            <p className={s.note}>
              We’ll keep their details in this tab. To save photos too, keep this page open and{" "}
              <a className={s.link} href="/login" target="_blank" rel="noopener">
                sign in
              </a>{" "}
              or{" "}
              <a className={s.link} href="/signup" target="_blank" rel="noopener">
                create an account
              </a>{" "}
              in a new tab.
            </p>
          )}
        </>
      )}
      <p className={s.note}>
        A clear front view works best. If a photo shows several people, pets or toys, tell us which
        one to draw for each character.
      </p>
    </div>
  );
}

export function StoryStep({ plan, update, editCast, problem }: Props & { editCast: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const visibleGoals = goals.filter(
    (goal, index) => expanded || index < 11 || plan.goals.includes(goal),
  );
  const child = plan.reader === readers[1];
  return (
    <div className={`${s.panel} ${s.narrow}`}>
      <div className={s.group}>
        <h2>What do you want the story to do?</h2>
        <FieldError problem={problem} field="goals" />
        <MultiChoice
          label="Story goals"
          selected={plan.goals}
          choices={[...visibleGoals, custom]}
          change={(goals) => update({ goals })}
        >
          {(expanded || visibleGoals.length < goals.length) && (
            <button
              type="button"
              className={s.moreGoals}
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              <Icon name={expanded ? "close" : "plus"} size={17} />
              {expanded ? "Show fewer" : "More goals"}
            </button>
          )}
        </MultiChoice>
        {plan.goals.includes(custom) && (
          <OwnChoice
            label="Your goal"
            value={plan.ownGoal}
            placeholder="Get excited about the first day of school"
            onChange={(ownGoal) => update({ ownGoal })}
          />
        )}
      </div>
      <div className={s.group}>
        <h2>How should it feel?</h2>
        <FieldError problem={problem} field="moods" />
        <MultiChoice
          label="Moods"
          selected={plan.moods}
          choices={[...moods, custom]}
          moodIcons
          change={(moods) => update({ moods })}
        />
        {plan.moods.includes(custom) && (
          <OwnChoice
            label="Your mood"
            value={plan.ownMood}
            placeholder="A little spooky, but still snuggly"
            onChange={(ownMood) => update({ ownMood })}
          />
        )}
      </div>
      <div className={s.group}>
        <FieldError problem={problem} field="reader" />
        <SingleChoice
          label="Who will read the story?"
          options={readers}
          value={plan.reader}
          onChange={(reader) => update({ reader })}
          samples={[
            "Richer language for a grown-up to read to a child.",
            "Short sentences and familiar words for kids to read on their own.",
          ]}
        />
      </div>
      <div className={s.group}>
        <FieldError problem={problem} field="voice" />
        <SingleChoice
          label="How should it sound?"
          options={voices}
          value={plan.voice}
          onChange={(voice) => update({ voice })}
          samples={
            child
              ? [
                  "“A little moonbeam came in.”",
                  "“One bright light. A star at night.”",
                  "“Step by step. Step by step.”",
                  "“Can you find the moon?”",
                  "‘Look up!’ ‘Is that the moon?’",
                  "“Pop! Up came the moon.”",
                ]
              : [
                  "“A moonbeam tiptoed across the windowsill.”",
                  "“Over the hill, as still as a mouse, a moonbeam crept into the house.”",
                  "“And each time the moon called, they sang, ‘Home we go!’”",
                  "“What’s hiding behind that cloud? Let’s count down together.”",
                  "‘Where did the moon go?’ ‘Check your pocket!’",
                  "“Whoosh! The moon slid down the sky. Plink! It landed in the pond.”",
                ]
          }
        />
      </div>
      <div className={s.group}>
        <label className={s.field}>
          Extra details to include <span>(optional)</span>
          <textarea
            maxLength={900}
            value={plan.details}
            rows={3}
            placeholder="A favorite toy, a family joke, a place you love or a moment you want in the story…"
            onChange={(e) => update({ details: e.target.value })}
          />
        </label>
        <FieldError problem={problem} field="photos" />
        <DetailPhotos plan={plan} update={update} editCast={editCast} />
      </div>
    </div>
  );
}
