"use client";

import { cn } from "@/lib/utils";
import { useWizard } from "../wizard-context";
import type { ArtStyle } from "@/types";

interface StyleOption {
  value: ArtStyle;
  label: string;
  description: string;
  emoji: string;
  colors: string;
}

const STYLE_OPTIONS: StyleOption[] = [
  {
    value: "watercolor",
    label: "Watercolor",
    description: "Soft, dreamy illustrations with gentle color washes",
    emoji: "🎨",
    colors: "from-blue-100 via-purple-100 to-pink-100",
  },
  {
    value: "cartoon",
    label: "Digital Cartoon",
    description: "Bright, clean lines with vibrant modern style",
    emoji: "✨",
    colors: "from-yellow-100 via-orange-100 to-red-100",
  },
  {
    value: "classic",
    label: "Storybook Classic",
    description: "Timeless illustration style like vintage picture books",
    emoji: "📚",
    colors: "from-amber-100 via-orange-100 to-yellow-100",
  },
  {
    value: "whimsical",
    label: "Whimsical Fantasy",
    description: "Magical and enchanting with fantastical elements",
    emoji: "🦄",
    colors: "from-purple-100 via-pink-100 to-rose-100",
  },
  {
    value: "pastel",
    label: "Soft Pastel",
    description: "Gentle, muted colors with a calming aesthetic",
    emoji: "🌸",
    colors: "from-pink-100 via-rose-100 to-purple-100",
  },
  {
    value: "bold",
    label: "Bold & Colorful",
    description: "High contrast with striking, eye-catching colors",
    emoji: "🌈",
    colors: "from-green-100 via-blue-100 to-purple-100",
  },
];

function StyleCard({
  style,
  isSelected,
  onSelect,
}: {
  style: StyleOption;
  isSelected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "relative flex flex-col items-center overflow-hidden rounded-2xl border-2 transition-all duration-300 text-left w-full group",
        isSelected
          ? "border-primary-500 shadow-lg scale-[1.02]"
          : "border-gray-200 hover:border-gray-300 hover:shadow-md"
      )}
    >
      {/* Color Preview */}
      <div className={cn(
        "w-full h-32 relative overflow-hidden bg-gradient-to-br",
        style.colors
      )}>
        {/* Decorative elements */}
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-6xl opacity-80 group-hover:scale-110 transition-transform duration-300">
            {style.emoji}
          </span>
        </div>

        {/* Floating shapes for visual interest */}
        <div className="absolute top-4 left-4 w-6 h-6 rounded-full bg-white/40" />
        <div className="absolute bottom-4 right-4 w-8 h-8 rounded-lg bg-white/30" />
        <div className="absolute top-1/2 right-8 w-4 h-4 rounded-full bg-white/50" />

        {/* Selected indicator overlay */}
        {isSelected && (
          <div className="absolute inset-0 bg-primary-600/20 flex items-center justify-center">
            <div className="absolute top-3 right-3 bg-primary-500 rounded-full p-1.5 shadow-lg">
              <svg
                className="w-5 h-5 text-white"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2.5}
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
          </div>
        )}
      </div>

      {/* Text Content */}
      <div className={cn(
        "w-full p-4 transition-colors",
        isSelected ? "bg-primary-50" : "bg-white"
      )}>
        <span
          className={cn(
            "font-bold text-lg block",
            isSelected ? "text-primary-700" : "text-gray-900"
          )}
        >
          {style.label}
        </span>
        <span className="text-sm text-gray-600 mt-1 block leading-relaxed">
          {style.description}
        </span>
      </div>
    </button>
  );
}

export function StyleStep() {
  const { data, setData } = useWizard();

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="text-center">
        <p className="text-gray-600 text-lg">
          Select the visual style for your book&apos;s illustrations. Each style
          will give your story a unique look and feel.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {STYLE_OPTIONS.map((style) => (
          <StyleCard
            key={style.value}
            style={style}
            isSelected={data.artStyle === style.value}
            onSelect={() => setData({ artStyle: style.value })}
          />
        ))}
      </div>

      {/* Preview section */}
      {data.artStyle && (
        <div className="mt-8 p-6 rounded-2xl bg-gradient-to-br from-gray-50 to-white border border-gray-100">
          <div className="flex items-center gap-3 mb-3">
            <span className="text-2xl">
              {STYLE_OPTIONS.find(s => s.value === data.artStyle)?.emoji}
            </span>
            <div>
              <h4 className="font-bold text-gray-900">
                {STYLE_OPTIONS.find(s => s.value === data.artStyle)?.label} selected
              </h4>
              <p className="text-sm text-gray-500">
                Your illustrations will have this beautiful style
              </p>
            </div>
          </div>
        </div>
      )}

      {!data.artStyle && (
        <div className="flex items-start gap-3 p-4 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200">
          <span className="text-xl">🎨</span>
          <p className="text-sm text-amber-700">
            Please select an art style to continue
          </p>
        </div>
      )}
    </div>
  );
}
