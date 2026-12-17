// Leave two image slots for the original artwork and isolated subject during edits.
export const bookPhotoLimit = 14;
export const characterPhotoLimit = 5;
export const detailPhotoLimit = 2;
export const detailLabelLimit = 100;
export const illustrationNotesLimit = 200;
export const photoTypes = ["image/jpeg", "image/png", "image/webp"];

export function photoError(file: { type: string; size: number }) {
  return file.size <= 0 || file.size > 2 * 1024 * 1024 || !photoTypes.includes(file.type)
    ? "Use a JPG, PNG or WebP up to 2 MB."
    : "";
}
