import { type PictureIdea, pageTextLimit, scenePages } from "../../../../convex/lib/bookLayout";
import {
  bookPhotoLimit,
  characterPhotoLimit,
  detailPhotoLimit,
  detailLabelLimit,
  illustrationNotesLimit,
  photoError,
} from "../../../../convex/lib/photoLimits";
import {
  genres,
  settings,
  styles as styleNames,
  goals,
  moods,
  readers,
  voices,
} from "../../../../convex/lib/storyOptions";
export { photoError };
export const steps = [
  "Book type",
  "Characters",
  "Setting",
  "Story",
  "Art style",
  "Details",
  "Preview",
] as const;
export const editorStep = steps.length;
export { genres, settings, goals, moods, readers, voices };
export const styles: string[] = styleNames;
export const custom = "My own idea";

export type Person = {
  templateId?: string;
  draftKey?: string;
  restorePhotos?: boolean;
  name: string;
  age?: string;
  pronouns?: string;
  appearance: string;
  illustrationNotes?: string;
  description: string;
  relationship: string;
  role: "main" | "supporting";
  photo?: File;
  additionalPhotos?: File[];
  photoNotes?: string;
};

export type Plan = {
  genres: string[];
  ownGenre: string;
  cast: Person[];
  keepCharacters?: boolean;
  pendingCharacters?: boolean;
  age: string;
  pronouns: string;
  worlds: string[];
  ownWorld: string;
  time: string;
  season: string;
  goals: string[];
  ownGoal: string;
  moods: string[];
  ownMood: string;
  voice: string;
  reader: string;
  details: string;
  detailPhotos?: { file: File; label: string }[];
  style: string;
  title: string;
  author: string;
  dedication: string;
  coverArt: "genre" | "world" | "style";
  draftCoverId?: string;
  account?: { key: string; owner: string };
  accountCoverUrl?: string;
  agreed: boolean;
  manuscript?: string[];
  pictures?: PictureIdea[];
  alternateManuscript?: string[];
  previousComparisons?: string[][];
  alternatePictures?: PictureIdea[];
  // Preserve any text entered in the previous sample editor.
  pageEdits: Record<number, string>;
};

// Keep the editable manuscript and cover intact when a comparison finishes.
export function withComparison(plan: Plan, manuscript: string[], pictures?: PictureIdea[]): Plan {
  return {
    ...plan,
    previousComparisons: plan.alternateManuscript
      ? [...(plan.previousComparisons ?? []), plan.alternateManuscript]
      : undefined,
    alternateManuscript: manuscript,
    alternatePictures: pictures,
  };
}

export function newPerson(role: Person["role"] = "supporting"): Person {
  return { role, name: "", appearance: "", description: "", relationship: "" };
}

export function newPlan(): Plan {
  return {
    genres: [],
    ownGenre: "",
    cast: [newPerson("main")],
    age: "",
    pronouns: "",
    worlds: [],
    ownWorld: "",
    time: "",
    season: "",
    goals: [],
    ownGoal: "",
    moods: [],
    ownMood: "",
    voice: voices[0],
    reader: readers[0],
    details: "",
    style: "",
    title: "",
    author: "",
    dedication: "",
    coverArt: "style",
    agreed: false,
    pageEdits: {},
  };
}

export const genreNames = (p: Plan) => p.genres.map((g) => (g === custom ? p.ownGenre.trim() : g));
export const worldNames = (p: Plan) => p.worlds.map((w) => (w === custom ? p.ownWorld.trim() : w));
export const goalNames = (p: Plan) => p.goals.map((g) => (g === custom ? p.ownGoal.trim() : g));
export const moodNames = (p: Plan) => p.moods.map((m) => (m === custom ? p.ownMood.trim() : m));
export const toggleChoice = (selected: string[], value: string) =>
  selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value];

// The first character is always the original hero, including in older drafts.
export function characterRole(person: Person, index: number): Person["role"] {
  return index === 0 || person.role === "main" ? "main" : "supporting";
}

export function photosFor(person: Person) {
  return person.photo ? [person.photo, ...(person.additionalPhotos ?? [])] : [];
}

export function appearanceOf(person: Person) {
  return (person.photo ? (person.photoNotes ?? "") : person.appearance).trim();
}

export function detailLabels(plan: Plan) {
  return (plan.detailPhotos ?? []).map((item) => item.label.trim());
}

export function bookTitle(p: Plan) {
  return p.title.trim();
}

export type Problem = {
  field:
    | "gallery"
    | "custom"
    | `person-${number}`
    | "age"
    | "goals"
    | "moods"
    | "reader"
    | "voice"
    | "photos"
    | "privacy"
    | "title"
    | "cover"
    | "story";
  message: string;
};
export function stepError(plan: Plan, step: number): string {
  return stepProblem(plan, step)?.message ?? "";
}

export function stepProblem(plan: Plan, step: number): Problem | undefined {
  switch (step) {
    case 0:
      if (!plan.genres.length || plan.genres.some((g) => g !== custom && !genres.includes(g)))
        return { field: "gallery", message: "Pick at least one book type." };
      if (plan.genres.includes(custom) && !plan.ownGenre.trim())
        return { field: "custom", message: "Write your book type or remove the empty field." };
      break;
    case 1:
      if (!plan.cast[0].name.trim())
        return { field: "person-0", message: "Give your hero a name or nickname." };
      if (!/^\d{1,3}$/.test(plan.age) || Number(plan.age) > 120)
        return { field: "age", message: "Enter the reader’s age in whole years, from 0 to 120." };
      if (plan.cast.flatMap(photosFor).length > bookPhotoLimit)
        return { field: "person-0", message: "Choose up to 14 photos across the whole cast." };
      for (const [index, person] of plan.cast.entries()) {
        if ((person.illustrationNotes?.length ?? 0) > illustrationNotesLimit)
          return {
            field: `person-${index}`,
            message: `Keep illustration details to ${illustrationNotesLimit} characters or fewer.`,
          };
        if (!person.name.trim())
          return {
            field: `person-${index}`,
            message: "Name each hero or companion, or remove the empty card.",
          };
        const files = photosFor(person);
        if (files.length > characterPhotoLimit)
          return { field: `person-${index}`, message: "Choose up to five photos per character." };
        if (files.some((file) => photoError(file)))
          return { field: `person-${index}`, message: "Check your character photos." };
      }
      break;
    case 2:
      if (!plan.worlds.length || plan.worlds.some((w) => w !== custom && !settings.includes(w)))
        return { field: "gallery", message: "Pick at least one setting." };
      if (plan.worlds.includes(custom) && !plan.ownWorld.trim())
        return { field: "custom", message: "Write your setting or remove the empty field." };
      break;
    case 3:
      if (!plan.goals.length || plan.goals.some((g) => g !== custom && !goals.includes(g)))
        return { field: "goals", message: "Choose at least one goal for your story." };
      if (plan.goals.includes(custom) && !plan.ownGoal.trim())
        return { field: "goals", message: "Write your own goal or uncheck “My own idea”." };
      if (!plan.moods.length || plan.moods.some((m) => m !== custom && !moods.includes(m)))
        return { field: "moods", message: "Choose at least one mood." };
      if (plan.moods.includes(custom) && (!plan.ownMood.trim() || plan.ownMood.length > 100))
        return { field: "moods", message: "Write a mood or uncheck “My own mood”." };
      if (!readers.includes(plan.reader))
        return { field: "reader", message: "Choose who will read the story." };
      if (!voices.includes(plan.voice))
        return { field: "voice", message: "Choose a way to tell the story." };
      if (
        plan.detailPhotos &&
        (plan.detailPhotos.length > detailPhotoLimit ||
          plan.detailPhotos.some((item) => photoError(item.file)))
      )
        return { field: "photos", message: "Check your story photos." };
      if (plan.cast.flatMap(photosFor).length + (plan.detailPhotos?.length ?? 0) > bookPhotoLimit)
        return {
          field: "photos",
          message:
            "Choose up to 14 photos in all. Remove a story photo or one of the cast’s extra views.",
        };
      if (detailLabels(plan).some((label) => !label || label.length > detailLabelLimit))
        return {
          field: "photos",
          message: "Tell us what to match in each story photo, or remove the photo.",
        };
      break;
    case 4:
      if (!styles.includes(plan.style))
        return { field: "gallery", message: "Choose a look for the illustrations." };
      break;
  }
}

export function allowedStep(plan: Plan, destination: number): number {
  const missing = steps.findIndex((_, index) => index < destination && stepError(plan, index));
  return missing === -1 ? destination : missing;
}

export function summary(plan: Plan) {
  const hero = plan.cast[0];
  return [
    [genreNames(plan).join(", ")],
    [
      [
        hero.name.trim(),
        "Hero",
        "Age " + plan.age,
        plan.pronouns,
        appearanceOf(hero),
        hero.illustrationNotes?.trim(),
        hero.description.trim(),
      ]
        .filter(Boolean)
        .join(" · "),
      ...plan.cast
        .slice(1)
        .map((c) =>
          [
            c.name.trim(),
            c.role === "main" ? "Hero" : "Companion",
            c.relationship.trim(),
            c.age && "Age " + c.age,
            c.pronouns,
            appearanceOf(c),
            c.illustrationNotes?.trim(),
            c.description.trim(),
          ]
            .filter(Boolean)
            .join(" · "),
        ),
    ],
    [[worldNames(plan).join(" → "), plan.time, plan.season].filter(Boolean).join(" · ")],
    [
      goalNames(plan).join(", "),
      moodNames(plan).join(", "),
      plan.reader,
      plan.voice,
      plan.details.trim(),
    ].filter(Boolean),
    [plan.style],
  ];
}

export const draftKey = "storybloom:book-plan:v1";
export const sampleKey = "storybloom:sample-name";

export function hasPlanContent(plan: Plan, step: number) {
  return (
    step > 0 ||
    plan.genres.length > 0 ||
    !!plan.ownGenre.trim() ||
    !!plan.cast[0].name.trim() ||
    !!plan.age ||
    !!plan.title.trim() ||
    !!plan.worlds.length
  );
}

export function draftText(plan: Plan, step: number, forPreview = false) {
  // Keep photos in memory only, including filenames and preview URLs.
  const cast = plan.cast.map(
    ({
      name,
      age,
      pronouns,
      role,
      relationship,
      description,
      appearance,
      illustrationNotes,
      templateId,
      draftKey,
      restorePhotos,
    }) => ({
      ...(!forPreview && { templateId, draftKey, restorePhotos }),
      name,
      age,
      pronouns,
      role,
      appearance,
      illustrationNotes,
      relationship,
      description,
    }),
  );
  return JSON.stringify({
    plan: {
      ...plan,
      cast,
      accountCoverUrl: undefined,
      detailPhotos: undefined,
      ...(forPreview && {
        keepCharacters: undefined,
        pendingCharacters: undefined,
        draftCoverId: undefined,
        account: undefined,
        alternateManuscript: undefined,
        previousComparisons: undefined,
        alternatePictures: undefined,
        pictures: undefined,
      }),
    },
    step,
  });
}

export function readDraft(raw: string) {
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return;
  }
  const { plan, step } = data ?? {};
  if (
    !Number.isInteger(step) ||
    step < 0 ||
    step > editorStep ||
    !Array.isArray(plan?.cast) ||
    plan.cast.length < 1 ||
    plan.cast.length > 4
  )
    return;
  const restored = newPlan();
  for (const key of [
    "ownGenre",
    "age",
    "pronouns",
    "ownWorld",
    "time",
    "season",
    "ownGoal",
    "style",
    "title",
    "author",
    "dedication",
  ] as const) {
    if (typeof plan[key] !== "string") return;
    restored[key] = plan[key];
  }
  // Preserve the answers of older single-select and pre-reader drafts.
  const groups = {
    genres: [...genres, custom],
    worlds: [...settings, custom],
    goals: [...goals, custom],
    moods: [...moods, custom],
  };
  restored.ownMood = typeof plan.ownMood === "string" ? plan.ownMood : "";
  for (const key of Object.keys(groups) as (keyof typeof groups)[]) {
    const legacy = plan[key.slice(0, -1)];
    const values = plan[key] ?? (legacy ? [legacy] : []);
    if (!Array.isArray(values)) return;
    restored[key] = [...new Set(values.filter((value) => groups[key].includes(value)))];
  }
  restored.reader = plan.reader ?? (plan.voice === "Early reader" ? readers[1] : readers[0]);
  restored.voice = ["Read aloud", "Early reader"].includes(plan.voice) ? voices[0] : plan.voice;
  restored.details = plan.details ?? plan.plot ?? "";
  if (
    typeof restored.details !== "string" ||
    typeof restored.reader !== "string" ||
    typeof restored.voice !== "string"
  )
    return;
  if (plan.coverArt === "genre" || plan.coverArt === "world") restored.coverArt = plan.coverArt;
  if (typeof plan.draftCoverId === "string" && /^[a-f0-9-]{36}$/.test(plan.draftCoverId))
    restored.draftCoverId = plan.draftCoverId;
  if (
    typeof plan.account?.owner === "string" &&
    typeof plan.account.key === "string" &&
    /^[a-f0-9-]{36}$/.test(plan.account.key)
  )
    restored.account = { key: plan.account.key, owner: plan.account.owner };
  // Older age ranges cannot tell us the child's exact age.
  if (!/^\d+$/.test(restored.age)) restored.age = "";
  restored.agreed = plan.agreed === true;
  if (!restored.title.trim() && typeof plan.titleHint === "string" && plan.titleHint.length <= 80)
    restored.title = plan.titleHint;
  function isManuscript(lines: unknown): lines is string[] {
    return (
      Array.isArray(lines) &&
      [scenePages, scenePages + 1].includes(lines.length) &&
      lines.every(
        (line: unknown, i: number) =>
          typeof line === "string" && line.length <= pageTextLimit(i + 2),
      )
    );
  }
  function readPictures(ideas: unknown) {
    if (
      !Array.isArray(ideas) ||
      ideas.length !== scenePages / 2 ||
      !ideas.every(
        (idea: PictureIdea) =>
          typeof idea?.text === "string" &&
          idea.text.length <= pageTextLimit(scenePages + 1) &&
          typeof idea.picture === "string" &&
          idea.picture.length <= 3000,
      )
    )
      return;
    return ideas.map(({ text, picture }: PictureIdea) => ({ text, picture }));
  }
  if (isManuscript(plan.manuscript)) {
    restored.manuscript = plan.manuscript;
    const pictures = readPictures(plan.pictures);
    if (pictures) restored.pictures = pictures;
    if (isManuscript(plan.alternateManuscript)) {
      restored.alternateManuscript = plan.alternateManuscript;
      const alternatePictures = readPictures(plan.alternatePictures);
      if (alternatePictures) restored.alternatePictures = alternatePictures;
      if (Array.isArray(plan.previousComparisons) && plan.previousComparisons.every(isManuscript))
        restored.previousComparisons = plan.previousComparisons;
    }
  }
  for (let index = 0; index < 22; index++) {
    const text = plan.pageEdits?.[index];
    if (typeof text === "string") restored.pageEdits[index] = text;
  }
  if (typeof plan.keepCharacters === "boolean") restored.keepCharacters = plan.keepCharacters;
  if (plan.pendingCharacters === true) restored.pendingCharacters = true;
  restored.cast = [];
  for (const person of plan.cast) {
    if (
      typeof person?.name !== "string" ||
      typeof person?.description !== "string" ||
      typeof person?.relationship !== "string"
    )
      return;
    restored.cast.push({
      ...(typeof person.templateId === "string" && { templateId: person.templateId }),
      ...(typeof person.draftKey === "string" && { draftKey: person.draftKey }),
      ...(person.restorePhotos === true && { restorePhotos: true }),
      ...(typeof person.age === "string" &&
        /^\d{1,3}$/.test(person.age) &&
        Number(person.age) <= 120 && { age: person.age }),
      ...(["She / her", "He / him", "They / them"].includes(person.pronouns) && {
        pronouns: person.pronouns,
      }),
      name: person.name,
      role: characterRole(person, restored.cast.length),
      appearance: typeof person.appearance === "string" ? person.appearance : "",
      ...(typeof person.illustrationNotes === "string" && {
        illustrationNotes: person.illustrationNotes,
      }),
      description: person.description,
      relationship: person.relationship,
    });
  }
  const destination = step === editorStep && !restored.manuscript ? steps.length - 1 : step;
  return { plan: restored, step: allowedStep(restored, destination) };
}
