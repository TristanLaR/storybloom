"use client";

import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface CharacterTemplate {
  _id: string;
  name: string;
  role: "main" | "supporting";
  description: string;
  referenceImageId?: string;
  imagePreview?: string;
  createdAt: number;
  updatedAt: number;
}

function CharacterCard({
  character,
  onEdit,
  onDelete,
}: {
  character: CharacterTemplate;
  onEdit: (char: CharacterTemplate) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="flex items-start gap-4 p-5 bg-white border-2 border-gray-100 rounded-2xl hover:border-primary-200 hover:shadow-md transition-all group">
      <div className="w-20 h-20 rounded-xl overflow-hidden bg-gradient-to-br from-primary-100 to-accent-100 flex-shrink-0 shadow-sm">
        {character.imagePreview ? (
          <img
            src={character.imagePreview}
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
        <div className="flex items-start justify-between">
          <div>
            <h3 className="font-bold text-gray-900 text-lg">{character.name}</h3>
            <span
              className={cn(
                "inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full mt-2",
                character.role === "main"
                  ? "bg-gradient-to-r from-primary-100 to-accent-100 text-primary-700"
                  : "bg-gray-100 text-gray-600"
              )}
            >
              {character.role === "main" ? "⭐ Main Character" : "Supporting"}
            </span>
          </div>
          <div className="flex gap-1 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              onClick={() => onEdit(character)}
              className="p-2 text-gray-400 hover:text-primary-600 rounded-xl hover:bg-primary-50 transition-colors"
            >
              <span className="text-lg">✏️</span>
            </button>
            <button
              onClick={() => onDelete(character._id)}
              className="p-2 text-gray-400 hover:text-red-600 rounded-xl hover:bg-red-50 transition-colors"
            >
              <span className="text-lg">🗑️</span>
            </button>
          </div>
        </div>
        {character.description && (
          <p className="text-sm text-gray-600 mt-2 line-clamp-2">
            {character.description}
          </p>
        )}
      </div>
    </div>
  );
}

export default function CharactersPage() {
  const characters = useQuery(api.characters.queries.getUserCharacterTemplates) || [];
  const createTemplate = useMutation(api.characters.mutations.createCharacterTemplate);
  const updateTemplate = useMutation(api.characters.mutations.updateCharacterTemplate);
  const deleteTemplate = useMutation(api.characters.mutations.deleteCharacterTemplate);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState<Partial<CharacterTemplate>>({
    name: "",
    role: "main",
    description: "",
  });
  const [imagePreview, setImagePreview] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) return;

    setIsLoading(true);
    setError(null);

    try {
      if (editingId) {
        await updateTemplate({
          templateId: editingId as any,
          name: formData.name,
          role: formData.role,
          description: formData.description,
        });
      } else {
        await createTemplate({
          name: formData.name || "",
          role: formData.role || "main",
          description: formData.description || "",
        });
      }

      setFormData({ name: "", role: "main", description: "" });
      setImagePreview(undefined);
      setEditingId(null);
      setIsFormOpen(false);
    } catch (err) {
      console.error("Failed to save character:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Failed to save character. Please try again."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleEdit = (character: CharacterTemplate) => {
    setEditingId(character._id);
    setFormData(character);
    setImagePreview(character.imagePreview);
    setIsFormOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this character?")) return;

    try {
      await deleteTemplate({ templateId: id as any });
    } catch (err) {
      console.error("Failed to delete character:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Failed to delete character. Please try again."
      );
    }
  };

  const handleCancel = () => {
    setEditingId(null);
    setFormData({ name: "", role: "main", description: "" });
    setImagePreview(undefined);
    setIsFormOpen(false);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary-100 to-accent-100 flex items-center justify-center">
              <span className="text-2xl">👥</span>
            </div>
            <h1 className="text-display text-4xl text-gray-900">My Characters</h1>
          </div>
          <p className="text-gray-600 text-lg">
            Create and manage character templates to reuse across your stories ✨
          </p>
        </div>
        <Link href="/dashboard">
          <Button variant="ghost">
            ← Back to Dashboard
          </Button>
        </Link>
      </div>

      {/* Error Message */}
      {error && (
        <div className="flex items-start gap-3 p-4 rounded-2xl bg-red-50 border border-red-200">
          <span className="text-xl">⚠️</span>
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* Create Character Form */}
      {isFormOpen ? (
        <div className="bg-white/80 backdrop-blur-sm rounded-3xl shadow-xl border border-white/50 p-6 sm:p-8">
          <div className="flex items-center gap-2 mb-6">
            <span className="text-2xl">{editingId ? "✏️" : "✨"}</span>
            <h2 className="text-xl font-bold text-gray-900">
              {editingId ? "Edit Character" : "Create New Character"}
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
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
                      <span className="text-xs text-gray-500">Add Photo</span>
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

              {/* Form Fields */}
              <div className="flex-1 space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Character Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Luna the Adventure Cat"
                    value={formData.name || ""}
                    onChange={(e) =>
                      setFormData({ ...formData, name: e.target.value })
                    }
                    className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 font-medium transition-all"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Character Role
                  </label>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, role: "main" })}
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
                      onClick={() => setFormData({ ...formData, role: "supporting" })}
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

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Description
              </label>
              <textarea
                placeholder="Describe this character's personality, appearance, and traits..."
                value={formData.description || ""}
                onChange={(e) =>
                  setFormData({ ...formData, description: e.target.value })
                }
                rows={4}
                className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500 transition-all"
              />
            </div>

            <div className="flex gap-3 justify-end pt-4 border-t border-gray-100">
              <Button
                type="button"
                variant="ghost"
                onClick={handleCancel}
                disabled={isLoading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={!formData.name || isLoading}
                isLoading={isLoading}
              >
                {editingId ? "Save Changes" : "Create Character"}
              </Button>
            </div>
          </form>
        </div>
      ) : (
        <button
          onClick={() => setIsFormOpen(true)}
          className="w-full p-8 border-2 border-dashed border-gray-300 rounded-3xl text-gray-500 hover:border-primary-400 hover:text-primary-600 hover:bg-primary-50 transition-all flex flex-col items-center justify-center gap-3 group"
        >
          <div className="w-16 h-16 rounded-2xl bg-gray-100 group-hover:bg-primary-100 flex items-center justify-center transition-colors">
            <span className="text-3xl">➕</span>
          </div>
          <span className="font-semibold text-lg">Create New Character</span>
          <span className="text-sm text-gray-400">Add a character to reuse in your stories</span>
        </button>
      )}

      {/* Characters Grid */}
      {characters.length === 0 && !isFormOpen ? (
        <div className="text-center py-16">
          <div className="relative w-32 h-32 mx-auto mb-6">
            <div className="absolute inset-0 bg-gradient-to-br from-primary-100 to-accent-100 rounded-full animate-pulse" />
            <div className="absolute inset-4 bg-white rounded-full flex items-center justify-center shadow-inner">
              <span className="text-5xl">👥</span>
            </div>
          </div>
          <h3 className="text-display text-2xl text-gray-900 mb-2">
            No characters yet
          </h3>
          <p className="text-gray-600 text-lg">
            Create your first character to get started!
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {characters.map((character) => (
            <CharacterCard
              key={character._id}
              character={character}
              onEdit={handleEdit}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {/* Stats */}
      {characters.length > 0 && (
        <div className="text-center p-4 bg-gray-50 rounded-2xl">
          <p className="text-sm text-gray-600">
            <span className="font-semibold text-primary-600">{characters.length}</span> character{characters.length !== 1 ? 's' : ''} in your library
          </p>
        </div>
      )}
    </div>
  );
}
