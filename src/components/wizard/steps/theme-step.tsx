"use client";

import { cn } from "@/lib/utils";
import { useWizard } from "../wizard-context";
import { Textarea } from "@/components/ui/input";
import type { ThemeCategory, Mood } from "@/types";

const THEME_CATEGORIES: { value: ThemeCategory; label: string; emoji: string }[] = [
  { value: "adventure", label: "Adventure", emoji: "🗺️" },
  { value: "friendship", label: "Friendship", emoji: "🤝" },
  { value: "family", label: "Family", emoji: "👨‍👩‍👧" },
  { value: "learning", label: "Learning", emoji: "📚" },
  { value: "bedtime", label: "Bedtime", emoji: "🌙" },
  { value: "custom", label: "Custom", emoji: "✨" },
];

const MOODS: { value: Mood; label: string; description: string; emoji: string }[] = [
  { value: "lighthearted", label: "Lighthearted", description: "Silly & funny", emoji: "😄" },
  { value: "gentle", label: "Gentle", description: "Soft & soothing", emoji: "🌸" },
  { value: "exciting", label: "Exciting", description: "Action & discovery", emoji: "🚀" },
  { value: "educational", label: "Educational", description: "Learn while reading", emoji: "💡" },
];

const SETTING_SUGGESTIONS = [
  { label: "Enchanted forest", emoji: "🌲" },
  { label: "Cozy home", emoji: "🏠" },
  { label: "Magical kingdom", emoji: "🏰" },
  { label: "Underwater world", emoji: "🐠" },
  { label: "Outer space", emoji: "🚀" },
  { label: "Farm", emoji: "🐄" },
];

const TIME_OPTIONS = [
  { value: "morning", label: "Morning", emoji: "🌅" },
  { value: "afternoon", label: "Afternoon", emoji: "☀️" },
  { value: "evening", label: "Evening", emoji: "🌆" },
  { value: "night", label: "Night", emoji: "🌙" },
];

const SEASON_OPTIONS = [
  { value: "spring", label: "Spring", emoji: "🌸" },
  { value: "summer", label: "Summer", emoji: "🌻" },
  { value: "autumn", label: "Autumn", emoji: "🍂" },
  { value: "winter", label: "Winter", emoji: "❄️" },
];

export function ThemeStep() {
  const { data, setData } = useWizard();

  const updateSetting = (updates: Partial<typeof data.setting>) => {
    setData({ setting: { ...data.setting, ...updates } });
  };

  return (
    <div className="max-w-xl mx-auto space-y-6">
      {/* Theme Category */}
      <div>
        <label className="text-label text-gray-700 mb-2 block">Story type</label>
        <div className="grid grid-cols-3 gap-2">
          {THEME_CATEGORIES.map((category) => (
            <button
              key={category.value}
              type="button"
              onClick={() => setData({ themeCategory: category.value })}
              className={cn(
                "option-card",
                data.themeCategory === category.value && "option-card-selected"
              )}
            >
              <span className="option-card-icon">{category.emoji}</span>
              <span className="option-card-label">{category.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Theme Description */}
      <div>
        <label className="text-label text-gray-700 mb-2 block">Describe your story</label>
        <Textarea
          value={data.theme}
          onChange={(e) => setData({ theme: e.target.value })}
          placeholder="e.g., A brave adventure about a child learning to face their fears..."
          rows={3}
        />
        <p className="text-xs text-gray-500 mt-1">Be detailed — this helps create something special!</p>
      </div>

      {/* Mood */}
      <div>
        <label className="text-label text-gray-700 mb-2 block">Mood</label>
        <div className="grid grid-cols-2 gap-2">
          {MOODS.map((mood) => (
            <button
              key={mood.value}
              type="button"
              onClick={() => setData({ mood: mood.value })}
              className={cn(
                "flex items-center gap-2.5 p-3 rounded-lg border text-left transition-colors",
                data.mood === mood.value
                  ? "border-primary-500 bg-primary-50"
                  : "border-gray-200 hover:border-gray-300"
              )}
            >
              <span className="text-xl">{mood.emoji}</span>
              <div>
                <span className={cn(
                  "text-sm font-semibold block",
                  data.mood === mood.value ? "text-primary-700" : "text-gray-700"
                )}>
                  {mood.label}
                </span>
                <span className="text-xs text-gray-500">{mood.description}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Setting */}
      <div>
        <label className="text-label text-gray-700 mb-2 block">Where does it take place?</label>
        <input
          type="text"
          value={data.setting.primary}
          onChange={(e) => updateSetting({ primary: e.target.value })}
          placeholder="Describe the setting..."
          className={cn(
            "w-full h-10 px-3 rounded-lg border text-sm",
            "focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500",
            data.setting.primary ? "border-primary-300" : "border-gray-300"
          )}
        />
        <div className="flex flex-wrap gap-1.5 mt-2">
          {SETTING_SUGGESTIONS.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => updateSetting({ primary: s.label })}
              className={cn(
                "chip",
                data.setting.primary === s.label && "chip-selected"
              )}
            >
              <span>{s.emoji}</span>
              <span>{s.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Time & Season */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="text-label text-gray-700 mb-2 block">
            Time <span className="text-gray-400 font-normal">(optional)</span>
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {TIME_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => updateSetting({
                  timeOfDay: data.setting.timeOfDay === opt.value ? undefined : opt.value
                })}
                className={cn(
                  "chip justify-center",
                  data.setting.timeOfDay === opt.value && "chip-selected"
                )}
              >
                <span>{opt.emoji}</span>
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="text-label text-gray-700 mb-2 block">
            Season <span className="text-gray-400 font-normal">(optional)</span>
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {SEASON_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => updateSetting({
                  season: data.setting.season === opt.value ? undefined : opt.value
                })}
                className={cn(
                  "chip justify-center",
                  data.setting.season === opt.value && "chip-selected"
                )}
              >
                <span>{opt.emoji}</span>
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Validation */}
      {(!data.themeCategory || !data.theme || !data.mood || !data.setting.primary) && (
        <div className="notice notice-info">
          <span>💡</span>
          <span>Fill in all fields to continue</span>
        </div>
      )}
    </div>
  );
}
