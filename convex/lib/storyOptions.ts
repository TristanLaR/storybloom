// Gallery order matches the numbered WebP illustrations in public/storybloom/wizard.
export const genres = [
  "Adventure",
  "Fairy tale",
  "Bedtime",
  "Mystery",
  "Space",
  "Silly story",
  "Dinosaurs",
  "Superheroes",
  "Friendship",
  "Sports",
  "Time travel",
  "Birthday",
];
export const settings = [
  "Enchanted forest",
  "Tropical island",
  "Cloud castle",
  "Little town",
  "Outer space",
  "At home",
  "Under the sea",
  "On the farm",
  "Dinosaur valley",
  "Snowy mountains",
  "At school",
  "Treehouse",
];

export const goals = [
  "Just for fun",
  "Build confidence",
  "Make friends",
  "Explore feelings",
  "Learn something",
  "Celebrate a milestone",
  "Try something new",
  "Practice kindness",
  "Face a fear",
  "Handle a change",
  "Wind down for bed",
  "Welcome a sibling",
  "Start school",
  "Learn to share",
  "Find my voice",
  "Manage anger",
  "Ask for help",
  "Keep trying",
  "Cope with worries",
  "Say goodbye",
  "Move to a new home",
  "Try a new food",
  "Practice patience",
  "Work as a team",
  "Care for nature",
  "Be myself",
  "Sleep on my own",
];
export const moodNames = [
  "Playful",
  "Cozy",
  "Exciting",
  "Magical",
  "Heartfelt",
  "Calm",
  "Curious",
  "Silly",
  "Mysterious",
  "Dreamy",
] as const;
export const moods: string[] = [...moodNames];
export const readers = ["An adult reads aloud", "A child reads independently"];
export const voices = [
  "Classic storytelling",
  "Rhyming",
  "Repeating refrain",
  "Interactive",
  "Lots of dialogue",
  "Sound effects",
];

// Character design stays the same when a family switches illustration media.
export const cartoonDesign =
  "Redraw each subject as a cartoon from scratch. Keep a warm, playful picture-book style with clean silhouettes, economical shapes and expressive gestures. Simplify the rendering while keeping individual facial proportions. Give adults natural head sizes and mature features, and children age-appropriate softness. Draw expressive eyes with a visible gaze unless the scene calls for closed eyes. Vary expressions across the cast. Keep toys and animals distinctive. Avoid photorealism, detailed skin texture and individual hairs.";

export const artDirections = {
  Watercolor:
    "Hand-painted luminous watercolor. Let transparent color pool and bloom on textured paper, with rosy washes on cheeks and loose brush shapes for hair.",
  "3D animation":
    "Sculpted 3D animation with rounded toy-like forms, matte materials, painted-on features and soft, colorful lighting.",
  Cartoon: "Hand-drawn cartoon, clean confident outlines, bright flat colors and expressive poses.",
  "Paper cutout":
    "Layered cut paper collage with visible fibers, crisp scissor edges, expressive cut-paper features and soft cast shadows.",
  "Colored pencil":
    "Colored pencil on warm paper with visible pencil strokes, hand-drawn curves and broad patches of light hatching.",
  "Clay animation":
    "Hand-shaped stop-motion clay miniature with rolled shapes, pinched details, shaped clay eyes and tactile fingerprints.",
  "Comic book":
    "Bold ink contours, vivid flat colors, halftone dots and dynamic action lines in a single scene without lettering or speech bubbles.",
  "Needle felt":
    "A handmade wool miniature with softly felted shapes, little stitched eyes, rosy felt cheeks and fuzzy edges.",
  Anime:
    "Hand-drawn anime with clean expressive linework, lively eyes, flat cel shadows and colorful painted scenery.",
  Crayon:
    "Chunky wax crayon strokes, lively uneven outlines and flecks of cream paper shining through the color.",
  "Pixel art":
    "Crisp square pixels, stepped contours, distinctive pixel faces, blocky highlights and vibrant 16-bit scenery without a game interface.",
  "Vintage ink":
    "Loose pen curves and sparse ink hatching with muted ochre, sage and rust washes on warm cream paper, like a vintage storybook.",
};
export type StyleName = keyof typeof artDirections;
export const styles = Object.keys(artDirections) as StyleName[];
export function artDirection(style: string) {
  if (style === "watercolor") return artDirections.Watercolor;
  if (style === "cartoon") return artDirections.Cartoon;
  return Object.prototype.hasOwnProperty.call(artDirections, style)
    ? artDirections[style as StyleName]
    : "";
}
