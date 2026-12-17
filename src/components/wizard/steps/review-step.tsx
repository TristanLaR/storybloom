"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { PRICING, usd } from "../../../../convex/lib/pricing";
import { useWizard, type WizardStep } from "../wizard-context";



const ART_STYLE_LABELS: Record<string, { label: string; emoji: string }> = {
  watercolor: { label: "Watercolor", emoji: "🎨" },
  cartoon: { label: "Digital Cartoon", emoji: "✨" },
  classic: { label: "Storybook Classic", emoji: "📚" },
  whimsical: { label: "Whimsical Fantasy", emoji: "🦄" },
  pastel: { label: "Soft Pastel", emoji: "🌸" },
  bold: { label: "Bold & Colorful", emoji: "🌈" },
};

const MOOD_LABELS: Record<string, { label: string; emoji: string }> = {
  lighthearted: { label: "Lighthearted & Funny", emoji: "😄" },
  gentle: { label: "Gentle & Calming", emoji: "🌸" },
  exciting: { label: "Exciting & Adventurous", emoji: "🚀" },
  educational: { label: "Educational", emoji: "💡" },
};

const THEME_CATEGORY_LABELS: Record<string, { label: string; emoji: string }> = {
  adventure: { label: "Adventure", emoji: "🗺️" },
  friendship: { label: "Friendship", emoji: "🤝" },
  family: { label: "Family", emoji: "👨‍👩‍👧" },
  learning: { label: "Learning", emoji: "📚" },
  bedtime: { label: "Bedtime", emoji: "🌙" },
  custom: { label: "Custom", emoji: "✨" },
};

function EditButton({
  onClick,
}: {
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1.5 text-primary-600 hover:text-primary-700 text-sm font-medium px-3 py-1.5 rounded-lg hover:bg-primary-50 transition-colors"
    >
      <span>✏️</span>
      Edit
    </button>
  );
}

function SummarySection({
  title,
  emoji,
  onEdit,
  children,
}: {
  title: string;
  emoji: string;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="p-5 bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="text-xl">{emoji}</span>
          <h4 className="font-bold text-gray-900">{title}</h4>
        </div>
        <EditButton onClick={onEdit} />
      </div>
      {children}
    </div>
  );
}

export function ReviewStep() {
  const { data, goToStep } = useWizard();
  const router = useRouter();
  const [isCreating, setIsCreating] = useState(false);

  const handleEdit = (step: WizardStep) => {
    goToStep(step);
  };

  const [error, setError] = useState("");
  const create = useMutation(api.books.mutations.createBookWithCharacters);
  const uploadUrl = useMutation(api.characters.mutations.referenceUpload);

  const handleCreateBook = async () => {
    if (!data.mood || !data.artStyle || isCreating) return;
    setIsCreating(true);
    setError("");
    try {
      const characters = await Promise.all(data.characters.map(async (character) => {
        const file = character.referenceImage;
        let referenceImageId = character.referenceImageId as Id<"_storage"> | undefined;
        if (file) {
          if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
            throw new Error("Choose a JPEG, PNG or WebP photo up to 2 MB per character.");
          }
          const response = await fetch(await uploadUrl(), {
            method: "POST", body: file, headers: { "Content-Type": file.type },
          });
          if (!response.ok) throw new Error("Couldn’t upload your photo. Please retry.");
          referenceImageId = (await response.json()).storageId;
        }
        return {
          name: character.name.trim(), role: character.role,
          description: character.description?.trim() || character.name.trim(),
          relationship: character.relationship || undefined, referenceImageId,
        };
      }));
      const { bookId } = await create({
        ...data, characters, artStyle: data.artStyle, mood: data.mood,
        authorName: data.authorName?.trim() || undefined,
      });
      router.push(`/book/${bookId}/generating`);
    } catch (err) {
      setError(err instanceof Error && !err.message.includes("CONVEX") ? err.message : "Couldn’t save your book. Check your details and sign in again if needed.");
      setIsCreating(false);
    }
  };

  const isValid =
    data.title &&
    data.theme &&
    data.themeCategory &&
    data.mood &&
    data.artStyle &&
    data.setting?.primary &&
    data.characters.length > 0;

  const artStyle = data.artStyle ? ART_STYLE_LABELS[data.artStyle] : null;
  const mood = data.mood ? MOOD_LABELS[data.mood] : null;
  const themeCategory = data.themeCategory ? THEME_CATEGORY_LABELS[data.themeCategory] : null;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="text-center">
        <p className="text-gray-600 text-lg">
          Almost there! Review your book details before we start creating magic. ✨
        </p>
      </div>

      {/* Title & Author */}
      <SummarySection title="Book Details" emoji="📖" onEdit={() => handleEdit("title")}>
        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 bg-gradient-to-r from-primary-50 to-accent-50 rounded-xl">
            <span className="text-sm text-gray-600">Title</span>
            <span className="font-bold text-gray-900 text-lg">{data.title || "Not set"}</span>
          </div>
          {data.authorName && (
            <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
              <span className="text-sm text-gray-600">Author</span>
              <span className="font-medium text-gray-900">{data.authorName}</span>
            </div>
          )}
        </div>
      </SummarySection>

      {/* Theme & Mood */}
      <SummarySection title="Story Theme" emoji="✨" onEdit={() => handleEdit("theme")}>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {themeCategory && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary-100 text-primary-700 rounded-full text-sm font-medium">
                <span>{themeCategory.emoji}</span>
                {themeCategory.label}
              </span>
            )}
            {mood && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-accent-100 text-accent-700 rounded-full text-sm font-medium">
                <span>{mood.emoji}</span>
                {mood.label}
              </span>
            )}
          </div>
          {data.theme && (
            <div className="p-3 bg-gray-50 rounded-xl">
              <span className="text-xs text-gray-500 block mb-1">Story Idea</span>
              <p className="text-sm text-gray-900">{data.theme}</p>
            </div>
          )}
        </div>
      </SummarySection>

      {/* Characters */}
      <SummarySection
        title={`Characters (${data.characters.length})`}
        emoji="👥"
        onEdit={() => handleEdit("characters")}
      >
        {data.characters.length === 0 ? (
          <p className="text-sm text-gray-500 italic">No characters added</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {data.characters.map((character) => (
              <div
                key={character.id}
                className="flex items-center gap-2 p-2 pr-4 bg-gray-50 rounded-xl"
              >
                <div className="w-10 h-10 rounded-lg overflow-hidden bg-gradient-to-br from-primary-100 to-accent-100 flex-shrink-0 flex items-center justify-center">
                  {character.referenceImagePreview ? (
                    <img
                      src={character.referenceImagePreview}
                      alt={character.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-lg">👤</span>
                  )}
                </div>
                <div>
                  <p className="text-sm font-semibold text-gray-900">
                    {character.name}
                  </p>
                  <p className="text-xs text-gray-500">
                    {character.role === "main" ? "⭐ Main" : "Supporting"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </SummarySection>

      {/* Setting */}
      <SummarySection title="Setting" emoji="🏰" onEdit={() => handleEdit("theme")}>
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-gray-900">
            <span className="text-lg">📍</span>
            <span className="font-medium">{data.setting.primary || "Not set"}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {data.setting.timeOfDay && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-gray-100 text-gray-700 rounded-lg text-xs font-medium capitalize">
                {data.setting.timeOfDay === "morning" && "🌅"}
                {data.setting.timeOfDay === "afternoon" && "☀️"}
                {data.setting.timeOfDay === "evening" && "🌆"}
                {data.setting.timeOfDay === "night" && "🌙"}
                {data.setting.timeOfDay}
              </span>
            )}
            {data.setting.season && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-gray-100 text-gray-700 rounded-lg text-xs font-medium capitalize">
                {data.setting.season === "spring" && "🌸"}
                {data.setting.season === "summer" && "🌻"}
                {data.setting.season === "autumn" && "🍂"}
                {data.setting.season === "winter" && "❄️"}
                {data.setting.season}
              </span>
            )}
          </div>
          {data.setting.additionalNotes && (
            <p className="text-xs text-gray-600 mt-2 italic">
              {data.setting.additionalNotes}
            </p>
          )}
        </div>
      </SummarySection>

      {/* Art Style */}
      <SummarySection title="Art Style" emoji="🎨" onEdit={() => handleEdit("style")}>
        {artStyle ? (
          <div className="flex items-center gap-3 p-3 bg-gradient-to-r from-primary-50 to-accent-50 rounded-xl">
            <span className="text-3xl">{artStyle.emoji}</span>
            <span className="font-bold text-gray-900 text-lg">{artStyle.label}</span>
          </div>
        ) : (
          <p className="text-sm text-gray-500 italic">Not selected</p>
        )}
      </SummarySection>

      {/* Pricing Card */}
      <div className="p-6 bg-gradient-to-br from-primary-500 to-accent-500 rounded-2xl text-white shadow-lg">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="text-2xl">✨</span>
            <h4 className="font-bold text-lg">Digital book</h4>
          </div>
          <div className="text-3xl font-bold">
            {usd(PRICING.generation)}
          </div>
        </div>
        <p className="text-white/80 text-sm">
          Includes high-resolution artwork and {PRICING.includedRevisions} illustration revisions. Move and resize cutouts for free. Additional revisions cost {usd(PRICING.regeneration)} each. Prices in USD.
        </p>
      </div>

      {/* Validation Warning */}
      {!isValid && (
        <div className="flex items-start gap-3 p-4 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200">
          <span className="text-xl">⚠️</span>
          <p className="text-sm text-amber-700">
            Please complete all required fields before creating your book
          </p>
        </div>
      )}

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <Button
        variant="primary"
        onClick={handleCreateBook}
        disabled={!isValid || isCreating}
        isLoading={isCreating}
        className="w-full"
        size="lg"
      >
        {isCreating ? "Saving your book…" : "Save and continue"}
      </Button>

      <p className="text-xs text-center text-gray-500">
        No charge until checkout. We send your story details to OpenAI to write and illustrate the book. We also send OpenAI any reference photos you add for the illustrations.
      </p>
    </div>
  );
}
