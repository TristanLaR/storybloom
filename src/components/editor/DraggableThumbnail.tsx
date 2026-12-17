"use client";

import { useState, useRef, useEffect } from "react";
import { bookCredit, isTextPage } from "../../../convex/lib/bookLayout";
import { Artwork, type Layer } from "./Artwork";
import { cn } from "@/lib/utils";

interface DraggableThumbnailProps {
  pageId: string;
  words?: string;
  pageNumber: number;
  imageUrl: string | null;
  layers?: Layer[];
  isSelected: boolean;
  isDragDisabled?: boolean;
  onSelect: () => void;
  onDragStart: (pageId: string) => void;
  onDragOver: (pageId: string) => void;
  onDragEnd: () => void;
  dragOverId: string | null;
  draggingId: string | null;
}

export function DraggableThumbnail({
  pageId,
  words,
  pageNumber,
  imageUrl,
  layers,
  isSelected,
  isDragDisabled = false,
  onSelect,
  onDragStart,
  onDragOver,
  onDragEnd,
  dragOverId,
  draggingId,
}: DraggableThumbnailProps) {
  const isDragging = draggingId === pageId;
  const isDraggedOver = dragOverId === pageId && draggingId !== pageId;

  return (
    <button
      type="button"
      aria-label={"Page " + pageNumber}
      aria-current={isSelected ? "page" : undefined}
      draggable={!isDragDisabled}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        onDragStart(pageId);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        onDragOver(pageId);
      }}
      onDragEnd={onDragEnd}
      onClick={onSelect}
      className={cn(
        "relative aspect-square rounded-lg overflow-hidden border-2 transition-all cursor-grab active:cursor-grabbing",
        isSelected
          ? "border-primary-500 ring-2 ring-primary-200"
          : "border-gray-200 hover:border-gray-300",
        isDragging && "opacity-50 scale-95",
        isDraggedOver && "border-primary-400 border-dashed bg-primary-50",
        isDragDisabled && "cursor-pointer",
      )}
    >
      {/* Drop indicator */}
      {isDraggedOver && (
        <div className="absolute inset-0 flex items-center justify-center bg-primary-100/50 z-10">
          <div className="w-1 h-full bg-primary-500 absolute left-0" />
        </div>
      )}

      <div className="absolute inset-0 bg-gray-100 flex items-center justify-center">
        {words !== undefined ? (
          <span className="flex h-full w-full items-center justify-center bg-[#fffbef] px-2 pb-4 text-center font-display text-[6px] text-ink">
            <span className="line-clamp-4 break-words">{words}</span>
          </span>
        ) : imageUrl ? (
          <Artwork imageUrl={imageUrl} layers={layers} pageNumber={pageNumber} />
        ) : (
          <div className="text-gray-400 text-xs">No image</div>
        )}
      </div>
      <div className="absolute bottom-0 left-0 right-0 bg-[#122b49ba] text-white text-xs py-1 px-2 flex items-center justify-between">
        <span>{pageNumber}</span>
        {!isDragDisabled && (
          <svg
            className="w-3 h-3 text-white/60"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M4 8h16M4 16h16"
            />
          </svg>
        )}
      </div>
    </button>
  );
}

interface PageThumbnailGridProps {
  coverUrl?: string | null;
  pictureAndText?: boolean;
  pages: Array<{
    _id: string;
    textContent: string;
    pageNumber: number;
    imageUrl: string | null;
    layers?: Layer[];
    pageType: "title" | "story" | "back_cover" | "dedication";
  }>;
  selectedPageIndex: number;
  onSelectPage: (index: number) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
}

export function PageThumbnailGrid({
  coverUrl,
  pages,
  pictureAndText,
  selectedPageIndex,
  onSelectPage,
  onReorder,
}: PageThumbnailGridProps) {
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const rail = strip.current;
    const selected = rail?.children[selectedPageIndex];
    if (!rail || !selected) return;
    const { left, right } = selected.getBoundingClientRect();
    const bounds = rail.getBoundingClientRect();
    if (left < bounds.left || right > bounds.right) {
      rail.scrollLeft += (left + right - bounds.left - bounds.right) / 2;
    }
  }, [selectedPageIndex]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const handleDragStart = (pageId: string) => {
    setDraggingId(pageId);
  };

  const handleDragOver = (pageId: string) => {
    if (draggingId && pageId !== draggingId) {
      setDragOverId(pageId);
    }
  };

  const handleDragEnd = () => {
    if (draggingId && dragOverId) {
      const fromIndex = pages.findIndex((p) => p._id === draggingId);
      const toIndex = pages.findIndex((p) => p._id === dragOverId);

      if (fromIndex !== -1 && toIndex !== -1 && fromIndex !== toIndex) {
        onReorder(fromIndex, toIndex);
      }
    }

    setDraggingId(null);
    setDragOverId(null);
  };

  return (
    <div
      ref={strip}
      className="flex overflow-x-auto gap-3 p-1 pb-2 [&>button]:shrink-0 [&>button]:w-16 md:[&>button]:w-20"
    >
      {pages.map((page, index) => {
        const isDragDisabled = page.pageType !== "story";
        const front = pictureAndText && page.pageType === "title";

        return (
          <DraggableThumbnail
            key={page._id}
            pageId={page._id}
            pageNumber={page.pageNumber}
            words={
              !front && isTextPage(page, pictureAndText)
                ? page.pageType === "dedication" && !page.textContent.trim()
                  ? bookCredit
                  : page.textContent
                : undefined
            }
            imageUrl={front ? (coverUrl ?? null) : page.imageUrl}
            layers={page.layers}
            isSelected={index === selectedPageIndex}
            isDragDisabled={isDragDisabled}
            onSelect={() => onSelectPage(index)}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
            dragOverId={dragOverId}
            draggingId={draggingId}
          />
        );
      })}
    </div>
  );
}
