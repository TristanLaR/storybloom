"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useWizard, Character } from "../wizard-context";
import Link from "next/link";
import type { CharacterRole } from "@/types";

const MAX_CHARACTERS = 4;

interface CharacterTemplate {
  _id: string;
  name: string;
  role?: "main" | "supporting";
  description: string;
  referenceImageId?: string;
  createdAt: number;
  updatedAt: number;
}

function CharacterCard({
  character,
  onEdit,
  onDelete,
}: {
  character: Character;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-start gap-3 p-3 bg-white border border-gray-200 rounded-lg group hover:border-gray-300 transition-colors">
      <div className="w-12 h-12 rounded-lg overflow-hidden bg-primary-100 flex-shrink-0 flex items-center justify-center">
        {character.referenceImagePreview ? (
          <img src={character.referenceImagePreview} alt={character.name} className="w-full h-full object-cover" />
        ) : (
          <span className="text-xl">👤</span>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h4 className="font-semibold text-gray-900 text-sm truncate">{character.name}</h4>
            <span className={cn(
              "inline-flex items-center gap-1 px-1.5 py-0.5 text-xs font-medium rounded mt-1",
              character.role === "main" ? "bg-primary-100 text-primary-700" : "bg-gray-100 text-gray-600"
            )}>
              {character.role === "main" ? "⭐ Main" : "Supporting"}
            </span>
          </div>
          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button onClick={onEdit} className="p-1 text-gray-400 hover:text-primary-600 rounded" aria-label="Edit">
              ✏️
            </button>
            <button onClick={onDelete} className="p-1 text-gray-400 hover:text-red-600 rounded" aria-label="Delete">
              🗑️
            </button>
          </div>
        </div>
        {character.description && (
          <p className="text-xs text-gray-500 mt-1 line-clamp-2">{character.description}</p>
        )}
      </div>
    </div>
  );
}

function CharacterForm({
  character,
  onSave,
  onCancel,
}: {
  character?: Character;
  onSave: (character: Character) => void;
  onCancel: () => void;
}) {
  const [formData, setFormData] = useState<Partial<Character>>(
    character || { id: crypto.randomUUID(), name: "", role: "main", description: "" }
  );
  const [imagePreview, setImagePreview] = useState<string | undefined>(character?.referenceImagePreview);

  const [imageError, setImageError] = useState("");
  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
        setImageError("Choose a JPEG, PNG or WebP photo up to 2 MB.");
        e.target.value = "";
        return;
      }
      e.target.value = "";
      setImageError("");
      setFormData((prev) => ({ ...prev, referenceImage: file }));
      const reader = new FileReader();
      reader.onloadend = () => setImagePreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.name?.trim() && !imageError) {
      onSave({ ...formData, referenceImagePreview: imagePreview } as Character);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-4 bg-gray-50 border border-gray-200 rounded-lg space-y-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-gray-700">
        {character ? "✏️ Edit" : "➕ New"} Character
      </div>

      {imageError && <p role="alert" className="text-sm text-red-700">{imageError}</p>}
      {(imageError || imagePreview || formData.referenceImageId) && (
        <button type="button" className="text-sm font-semibold text-primary-700" onClick={() => {
          setImagePreview(undefined);
          setImageError("");
          setFormData(prev => ({ ...prev, referenceImageId: undefined, referenceImage: undefined }));
        }}>Continue without a photo</button>
      )}
      <div className="flex gap-4">
        <label className="w-16 h-16 rounded-lg border-2 border-dashed border-gray-300 focus-within:ring-2 hover:border-primary-400 cursor-pointer overflow-hidden bg-white flex-shrink-0 flex items-center justify-center transition-colors">
          {imagePreview ? (
            <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
          ) : (
            <span className="text-xl text-gray-400">📸</span>
          )}
          <input type="file" aria-label="Character reference photo, up to 2 MB" accept="image/jpeg,image/png,image/webp" onChange={handleImageChange} className="sr-only" />
        </label>

        <div className="flex-1 space-y-3">
          <input
            type="text"
            placeholder="Character name"
            value={formData.name || ""}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            className="w-full h-9 px-3 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
            required
          />

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setFormData({ ...formData, role: "main" as CharacterRole })}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm font-medium transition-colors",
                formData.role === "main"
                  ? "border-primary-500 bg-primary-50 text-primary-700"
                  : "border-gray-200 text-gray-600"
              )}
            >
              ⭐ Main
            </button>
            <button
              type="button"
              onClick={() => setFormData({ ...formData, role: "supporting" as CharacterRole })}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm font-medium transition-colors",
                formData.role === "supporting"
                  ? "border-primary-500 bg-primary-50 text-primary-700"
                  : "border-gray-200 text-gray-600"
              )}
            >
              👥 Supporting
            </button>
          </div>
        </div>
      </div>

      <textarea
        placeholder="Description (personality, appearance...)"
        value={formData.description || ""}
        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
        rows={2}
        className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 resize-none"
      />

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
        <Button type="submit" size="sm" disabled={!formData.name?.trim() || !!imageError}>
          {character ? "Save" : "Add"}
        </Button>
      </div>
    </form>
  );
}

export function CharactersStep() {
  const { data, setData } = useWizard();
  const templates = useQuery(api.characters.queries.getUserCharacterTemplates) || [];

  const [isAddingNew, setIsAddingNew] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showLibrary, setShowLibrary] = useState(true);

  const canAddMore = data.characters.length < MAX_CHARACTERS;

  const handleAddCharacter = (character: Character) => {
    setData({ characters: [...data.characters, character] });
    setIsAddingNew(false);
  };

  const handleUpdateCharacter = (updatedCharacter: Character) => {
    setData({
      characters: data.characters.map((c) =>
        c.id === updatedCharacter.id ? updatedCharacter : c
      ),
    });
    setEditingId(null);
  };

  const handleDeleteCharacter = (id: string) => {
    setData({ characters: data.characters.filter((c) => c.id !== id) });
  };

  const handleAddFromTemplate = (template: CharacterTemplate) => {
    const character: Character = {
      id: crypto.randomUUID(),
      name: template.name,
      role: data.characters.length ? "supporting" : "main",
      description: template.description,
      referenceImageId: template.referenceImageId,
    };
    handleAddCharacter(character);
  };

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <p className="text-gray-500 text-center text-sm">
        Add up to {MAX_CHARACTERS} characters for your story.
      </p>

      {/* Progress */}
      <div className="flex items-center justify-center gap-1.5">
        {Array.from({ length: MAX_CHARACTERS }).map((_, i) => (
          <div
            key={i}
            className={cn(
              "w-8 h-8 rounded-lg flex items-center justify-center text-sm font-medium",
              i < data.characters.length
                ? "bg-primary-600 text-white"
                : "bg-gray-100 text-gray-400"
            )}
          >
            {i < data.characters.length ? "⭐" : i + 1}
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-0.5 bg-gray-100 rounded-lg">
        <button
          onClick={() => setShowLibrary(true)}
          className={cn(
            "flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors",
            showLibrary ? "bg-white text-gray-900 shadow-sm" : "text-gray-600"
          )}
        >
          📚 Library ({templates.length})
        </button>
        <button
          onClick={() => setShowLibrary(false)}
          className={cn(
            "flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors",
            !showLibrary ? "bg-white text-gray-900 shadow-sm" : "text-gray-600"
          )}
        >
          ✨ Create
        </button>
      </div>

      {/* Library Tab */}
      {showLibrary && (
        <div className="space-y-2">
          {templates.length === 0 ? (
            <div className="text-center py-8 bg-gray-50 rounded-lg border border-gray-200">
              <span className="text-3xl block mb-2">👥</span>
              <p className="text-sm text-gray-500 mb-3">No saved characters</p>
              <Link href="/characters">
                <Button variant="outline" size="sm">Create Characters</Button>
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {templates
                .filter((t) => !data.characters.some((c) => c.name === t.name))
                .map((template) => (
                  <button
                    key={template._id}
                    onClick={() => canAddMore && handleAddFromTemplate(template)}
                    disabled={!canAddMore}
                    className={cn(
                      "flex items-center gap-2 p-3 rounded-lg border text-left transition-colors",
                      canAddMore
                        ? "border-gray-200 hover:border-primary-300 hover:bg-primary-50"
                        : "border-gray-100 opacity-50 cursor-not-allowed"
                    )}
                  >
                    <div className="w-10 h-10 rounded-lg bg-primary-100 flex items-center justify-center flex-shrink-0">
                      <span className="text-lg">👤</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm text-gray-900 truncate">{template.name}</p>
                    </div>
                    <span className="w-6 h-6 rounded bg-gray-100 flex items-center justify-center text-primary-600 text-lg">+</span>
                  </button>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Create Tab */}
      {!showLibrary && (
        <div className="space-y-2">
          {data.characters.map((character) =>
            editingId === character.id ? (
              <CharacterForm
                key={character.id}
                character={character}
                onSave={handleUpdateCharacter}
                onCancel={() => setEditingId(null)}
              />
            ) : (
              <CharacterCard
                key={character.id}
                character={character}
                onEdit={() => setEditingId(character.id)}
                onDelete={() => handleDeleteCharacter(character.id)}
              />
            )
          )}

          {isAddingNew ? (
            <CharacterForm onSave={handleAddCharacter} onCancel={() => setIsAddingNew(false)} />
          ) : (
            canAddMore && (
              <button
                onClick={() => setIsAddingNew(true)}
                className="w-full p-4 border-2 border-dashed border-gray-200 rounded-lg text-gray-500 hover:border-primary-300 hover:text-primary-600 hover:bg-primary-50 transition-colors flex items-center justify-center gap-2"
              >
                <span className="text-lg">➕</span>
                <span className="font-medium text-sm">Add Character</span>
              </button>
            )
          )}
        </div>
      )}

      {/* Count */}
      <p className="text-xs text-center text-gray-400">
        {data.characters.length} of {MAX_CHARACTERS} characters
      </p>

      {data.characters.length === 0 && (
        <div className="notice notice-warning">
          <span>👋</span>
          <span>Add at least one character to continue</span>
        </div>
      )}
    </div>
  );
}
