import {
  type Plan,
  appearanceOf,
  characterRole,
  detailLabels,
  bookTitle,
  genreNames,
  goalNames,
  moodNames,
  worldNames,
} from "./plan";

// Both local testing and purchased books pass through the same writer.
export function storyInput(plan: Plan, visualDetails = detailLabels(plan)) {
  const places = worldNames(plan);
  const genres = genreNames(plan);
  const moods = moodNames(plan);
  return {
    title: bookTitle(plan),
    authorName: plan.author.trim() || undefined,
    theme: genres.join(", "),
    mood: moods[0],
    artStyle: plan.style,
    setting: { primary: places[0], season: plan.season, timeOfDay: plan.time },
    characters: plan.cast.map((person, index) => ({
      name: person.name.trim(),
      role: characterRole(person, index),
      relationship: person.relationship.trim() || undefined,
      illustrationNotes: person.illustrationNotes?.trim() || undefined,
      description:
        [
          person.age && "Age " + person.age,
          index > 0 && person.pronouns && "Pronouns " + person.pronouns,
          appearanceOf(person) && "Appearance — " + appearanceOf(person),
          person.description.trim() && "Personality — " + person.description.trim(),
        ]
          .filter(Boolean)
          .join(". ") || person.name.trim(),
    })),
    preferences: {
      age: Number(plan.age),
      pronouns: plan.pronouns,
      reader: plan.reader,
      voice: plan.voice,
      genres,
      places,
      goals: goalNames(plan),
      moods,
      details: plan.details.trim(),
      ...(visualDetails.length ? { visualDetails } : {}),
      dedication: plan.dedication.trim(),
    },
  };
}
