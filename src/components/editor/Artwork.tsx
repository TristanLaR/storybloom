import Image from "next/image";
import type { FunctionReturnType } from "convex/server";
import type { api } from "../../../convex/_generated/api";

export type BookPage = FunctionReturnType<typeof api.pages.queries.getBookPagesWithImages>[number];
export type Layer = BookPage["layers"][number];
export type Access = NonNullable<FunctionReturnType<typeof api.books.queries.illustrationStatus>>;

export function Artwork({
  imageUrl,
  layers = [],
  pageNumber,
}: {
  imageUrl: string | null;
  layers?: Layer[];
  pageNumber: number;
}) {
  return (
    <>
      {imageUrl && (
        <Image
          unoptimized
          fill
          draggable={false}
          src={imageUrl}
          alt={`Page ${pageNumber}`}
          className="object-cover select-none"
        />
      )}
      {layers.map(
        ({ imageId, url, x, y, scale, label }) =>
          url && (
            <Image
              key={imageId}
              unoptimized
              fill
              draggable={false}
              src={url}
              alt={label}
              className="pointer-events-none object-cover select-none"
              style={{ transform: `translate(${100 * x}%, ${100 * y}%) scale(${scale})` }}
            />
          ),
      )}
    </>
  );
}
