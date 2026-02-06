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
  role: "main" | "supporting";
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
    <div className="flex items-start gap-4 p-4 bg-white border-2 border-gray-100 rounded-2xl hover:border-primary-200 hover:shadow-md transition-all group">
      <div className="w-20 h-20 rounded-xl overflow-hidden bg-gradient-to-br from-primary-100 to-accent-100 flex-shrink-0 shadow-sm">
        {character.referenceImagePreview ? (
          <img
            src={character.referenceImagePreview}
            alt={character.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <span className="text-3xl">👤</span>
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <h4 className="font-bold text-gray-900 text-lg">{character.name}</h4>
            <span
              className={cn(
                "inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full mt-1.5",
                character.role === "main"
                  ? "bg-gradient-to-r from-primary-100 to-accent-100 text-primary-700"
                  : "bg-gray-100 text-gray-600"
              )}
            >
              {character.role === "main" ? "⭐ Main Character" : "Supporting"}
            </span>
            {character.description && (
              <p className="text-sm text-gray-600 mt-2 line-clamp-2">
                {character.description}
              </p>
            )}
          </div>
          <div className="flex gap-1 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              onClick={onEdit}
              className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-xl transition-colors"
              aria-label="Edit"
            >
              <span className="text-lg">✏️</span>
            </button>
            <button
              onClick={onDelete}
              className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
              aria-label="Delete"
            >
              <span className="text-lg">🗑️</span>
            </button>
          </div>
        </div>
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
    character || {
      id: crypto.randomUUID(),
      name: "",
      role: "main",
      description: "",
    }
  );
  const [imagePreview, setImagePreview] = useState<string | undefined>(
    character?.referenceImagePreview
  );

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setFormData((prev) => ({ ...prev, referenceImage: file }));
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.name) {
      onSave({
        ...formData,
        referenceImagePreview: imagePreview,
      } as Character);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5 p-6 bg-white border-2 border-primary-100 rounded-2xl shadow-sm">
      <div className="flex items-center gap-2">
        <span className="text-xl">{character ? "✏️" : "✨"}</span>
        <h3 className="text-lg font-bold text-gray-900">
          {character ? "Edit Character" : "Add New Character"}
        </h3>
      </div>

      <div className="flex gap-6">
        {/* Image Upload */}
        <div className="flex-shrink-0">
          <label className="block w-28 h-28 rounded-2xl border-2 border-dashed border-gray-300 hover:border-primary-400 cursor-pointer overflow-hidden bg-gradient-to-br from-gray-50 to-white transition-colors">
            {imagePreview ? (
              <img
                src={imagePreview}
                alt="Preview"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center">
                <span className="text-3xl mb-1">📸</span>
                <span className="text-xs text-gray-500 text-center px-2">Add Photo</span>
              </div>
            )}
            <input
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              className="hidden"
            />
          </label>
        </div>

        <div className="flex-1 space-y-4">
          {/* Character Name */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Character Name
            </label>
            <input
              type="text"
              placeholder="e.g., Luna the Brave Fox"
              value={formData.name || ""}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 font-medium transition-all"
              required
            />
          </div>

          {/* Character Role */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Role
            </label>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setFormData({ ...formData, role: "main" as CharacterRole })}
                className={cn(
                  "flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 transition-all",
                  formData.role === "main"
                    ? "border-primary-500 bg-primary-50 text-primary-700"
                    : "border-gray-200 text-gray-700 hover:border-gray-300"
                )}
              >
                <span>⭐</span>
                <span className="text-sm font-medium">Main Character</span>
              </button>
              <button
                type="button"
                onClick={() => setFormData({ ...formData, role: "supporting" as CharacterRole })}
                className={cn(
                  "flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 transition-all",
                  formData.role === "supporting"
                    ? "border-primary-500 bg-primary-50 text-primary-700"
                    : "border-gray-200 text-gray-700 hover:border-gray-300"
                )}
              >
                <span>👥</span>
                <span className="text-sm font-medium">Supporting</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Description */}
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-2">
          Description
        </label>
        <textarea
          placeholder="Describe personality, appearance, and traits... (e.g., brave, curious, loves adventures)"
          value={formData.description || ""}
          onChange={(e) => setFormData({ ...formData, description: e.target.value })}
          rows={3}
          className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-all"
        />
      </div>

      {/* Actions */}
      <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={!formData.name}>
          {character ? "Save Changes" : "Add Character"}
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
      role: template.role,
      description: template.description,
    };
    handleAddCharacter(character);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <p className="text-gray-600 text-center text-lg">
        Who will star in your story? Add up to {MAX_CHARACTERS} characters.
      </p>

      {/* Progress indicator */}
      <div className="flex items-center justify-center gap-2">
        {Array.from({ length: MAX_CHARACTERS }).map((_, i) => (
          <div
            key={i}
            className={cn(
              "w-10 h-10 rounded-xl flex items-center justify-center transition-all",
              i < data.characters.length
                ? "bg-gradient-to-br from-primary-500 to-accent-500 text-white shadow-md"
                : "bg-gray-100 text-gray-400"
            )}
          >
            {i < data.characters.length ? (
              <span className="text-lg">⭐</span>
            ) : (
              <span className="text-lg">👤</span>
            )}
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 p-1 bg-gray-100 rounded-xl">
        <button
          onClick={() => setShowLibrary(true)}
          className={cn(
            "flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-medium transition-all",
            showLibrary
              ? "bg-white text-gray-900 shadow-sm"
              : "text-gray-600 hover:text-gray-900"
          )}
        >
          <span>📚</span>
          My Characters ({templates.length})
        </button>
        <button
          onClick={() => setShowLibrary(false)}
          className={cn(
            "flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-medium transition-all",
            !showLibrary
              ? "bg-white text-gray-900 shadow-sm"
              : "text-gray-600 hover:text-gray-900"
          )}
        >
          <span>✨</span>
          Create New
        </button>
      </div>

      {/* Library Tab */}
      {showLibrary && (
        <div className="space-y-4">
          {templates.length === 0 ? (
            <div className="text-center py-12 bg-gradient-to-br from-gray-50 to-white rounded-2xl border border-gray-100">
              <div className="w-20 h-20 mx-auto bg-gradient-to-br from-primary-100 to-accent-100 rounded-2xl flex items-center justify-center mb-4">
                <span className="text-4xl">👥</span>
              </div>
              <p className="text-gray-600 mb-4">
                No characters in your library yet
              </p>
              <Link href="/characters">
                <Button variant="outline">
                  <span className="mr-2">✨</span>
                  Create Characters
                </Button>
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {templates
                .filter((t) => !data.characters.some((c) => c.name === t.name))
                .map((template) => (
                  <button
                    key={template._id}
                    onClick={() => {
                      if (canAddMore) {
                        handleAddFromTemplate(template);
                      }
                    }}
                    disabled={!canAddMore}
                    className={cn(
                      "flex items-center gap-3 p-4 rounded-2xl border-2 transition-all text-left group",
                      canAddMore
                        ? "border-gray-200 hover:border-primary-400 hover:bg-primary-50 cursor-pointer"
                        : "border-gray-100 opacity-50 cursor-not-allowed"
                    )}
                  >
                    <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-primary-100 to-accent-100 flex-shrink-0 overflow-hidden flex items-center justify-center">
                      <span className="text-2xl">👤</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900 truncate">
                        {template.name}
                      </p>
                      <p className="text-xs text-gray-500">
                        {template.role === "main" ? "⭐ Main" : "Supporting"}
                      </p>
                    </div>
                    <div className="w-8 h-8 rounded-lg bg-primary-100 flex items-center justify-center text-primary-600 group-hover:bg-primary-500 group-hover:text-white transition-colors">
                      <span className="text-lg">+</span>
                    </div>
                  </button>
                ))}
            </div>
          )}
        </div>
      )}

      {/* Custom Characters Tab */}
      {!showLibrary && (
        <div className="space-y-4">
          {/* Selected Characters */}
          <div className="space-y-3">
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

            {/* Add New Form */}
            {isAddingNew ? (
              <CharacterForm
                onSave={handleAddCharacter}
                onCancel={() => setIsAddingNew(false)}
              />
            ) : (
              canAddMore && (
                <button
                  onClick={() => setIsAddingNew(true)}
                  className="w-full p-6 border-2 border-dashed border-gray-300 rounded-2xl text-gray-500 hover:border-primary-400 hover:text-primary-600 hover:bg-primary-50 transition-all flex flex-col items-center justify-center gap-2 group"
                >
                  <div className="w-12 h-12 rounded-xl bg-gray-100 group-hover:bg-primary-100 flex items-center justify-center transition-colors">
                    <span className="text-2xl">➕</span>
                  </div>
                  <span className="font-medium">Add Custom Character</span>
                </button>
              )
            )}
          </div>
        </div>
      )}

      {/* Character count */}
      <p className="text-sm text-center text-gray-500">
        <span className="font-semibold text-primary-600">{data.characters.length}</span> of {MAX_CHARACTERS} characters added
      </p>

      {data.characters.length === 0 && (
        <div className="flex items-start gap-3 p-4 rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200">
          <span className="text-xl">👋</span>
          <p className="text-sm text-amber-700">
            Please add at least one character to continue — every story needs a hero!
          </p>
        </div>
      )}
    </div>
  );
}
