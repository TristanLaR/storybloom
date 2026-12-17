// The editor measures from the center with y increasing downwards.
// PDF coordinates start at the bottom left.
export function layerPlacement(
  { x, y, scale }: { x: number; y: number; scale: number },
  width: number,
  height: number,
) {
  return {
    x: (0.5 + x - scale / 2) * width,
    y: (0.5 - y - scale / 2) * height,
    width: scale * width,
    height: scale * height,
  };
}
