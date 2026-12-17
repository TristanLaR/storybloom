"use client";

import { useAction, useMutation } from "convex/react";
import { useRef, useState, type PointerEvent } from "react";
import Image from "next/image";
import { api } from "../../../convex/_generated/api";
import { BookPayment } from "@/components/payment/BookPayment";
import { Button } from "@/components/ui/button";
import { Artwork, type Access, type BookPage, type Layer } from "./Artwork";

const modes = {
  edit: ["Edit a detail", "Give the little fox a red scarf."],
  add: ["Add a cutout", "A tiny yellow butterfly with blue spots."],
  separate: ["Separate a subject", "The fox in the red scarf."],
  cover: ["Edit the cover", "Make the sky a soft sunset pink."],
} as const;
type Mode = keyof typeof modes;
const clamp = (n: number) => Math.min(1, Math.max(-1, n));

function LayerPosition({ page, layer, onDone }: { page: BookPage; layer: Layer; onDone: () => void }) {
  const move = useMutation(api.pages.mutations.moveLayer);
  const [position, setPosition] = useState({ x: layer.x, y: layer.y, scale: layer.scale });
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  function grab(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const width = e.currentTarget.clientWidth;
    start.current = {
      x: e.clientX / width - position.x,
      y: e.clientY / width - position.y,
      id: e.pointerId,
    };
  }
  function drag(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerId !== start.current?.id) return;
    const width = e.currentTarget.clientWidth;
    setPosition({
      ...position,
      x: clamp(e.clientX / width - start.current.x),
      y: clamp(e.clientY / width - start.current.y),
    });
  }
  async function save() {
    setSaving(true);
    try {
      await move({ pageId: page._id, imageId: layer.imageId, ...position });
      onDone();
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="grid gap-5 sm:grid-cols-[1.4fr_1fr] sm:items-center">
      <div
        className="relative aspect-square touch-none cursor-move overflow-hidden rounded-xl bg-gray-100"
        onPointerDown={grab}
        onPointerMove={drag}
        onLostPointerCapture={() => {
          start.current = null;
        }}
      >
        <Artwork
          {...page}
          layers={page.layers.map((l) => (l.imageId === layer.imageId ? { ...l, ...position } : l))}
        />
      </div>
      <div className="space-y-4 text-sm">
        <p>
          Drag anywhere on the picture to move <strong>{layer.label}</strong>, or adjust the sliders.
          Moving and resizing are free.
        </p>
        {(["x", "y", "scale"] as const).map((key) => (
          <label key={key} className="block">
            <span className="flex justify-between font-medium">
              {{ x: "Horizontal", y: "Vertical", scale: "Size" }[key]}
              <span>{Math.round(position[key] * 100)}%</span>
            </span>
            <input
              className="w-full accent-primary-600"
              type="range"
              min={key === "scale" ? 10 : -100}
              max={key === "scale" ? 200 : 100}
              value={Math.round(position[key] * 100)}
              onChange={(e) => setPosition({ ...position, [key]: e.target.valueAsNumber / 100 })}
            />
          </label>
        ))}
        {error && <p role="alert">Couldn’t save this position. Try again.</p>}
        <div className="flex flex-wrap gap-2">
          <Button isLoading={saving} onClick={save}>
            Save position
          </Button>
          <Button variant="ghost" onClick={() => setPosition({ x: 0, y: 0, scale: 1 })}>
            Center at 100%
          </Button>
        </div>
      </div>
    </div>
  );
}

export function IllustrationTools({ page, access }: { page: BookPage; access: Access }) {
  const revise = useAction(api.books.actions.regeneratePageImage);
  const reviseCover = useAction(api.books.actions.regenerateCover);
  const [mode, setMode] = useState<Mode>("edit");
  const [prompt, setPrompt] = useState("");
  const [activeId, setActiveId] = useState("");
  const [moving, setMoving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const active = page.layers.find((l) => l.imageId === activeId);
  const busy = submitting || access.job?.status === "pending" || access.job?.status === "in_progress";

  async function apply() {
    if (!prompt.trim() || busy) return;
    setSubmitting(true);
    setMessage("");
    try {
      if (mode === "cover") {
        await reviseCover({ bookId: page.bookId, newPrompt: prompt });
      } else {
        await revise({
          pageId: page._id,
          operation: mode,
          newPrompt: prompt,
          layerId: mode === "edit" ? active?.imageId : undefined,
        });
      }
      setActiveId("");
      setPrompt("");
      setMessage(
        mode === "add" || mode === "separate" ? "Select a layer to move it." : "Changes saved.",
      );
    } catch {
      setMessage("Couldn’t finish this change. Please check your description and retry.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="space-y-3 text-[.97rem] text-ink">
      <h3 className="font-extrabold text-base">Illustration</h3>
      {page.layers.length > 0 && (
        <>
          <label className="block">
            Selected layer
            <select
              value={active?.imageId ?? ""}
              onChange={(e) => setActiveId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-300 bg-white p-2"
            >
              <option value="">Background</option>
              {page.layers.map((l) => (
                <option key={l.imageId} value={l.imageId}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          {active && (
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                setMoving(true);
                dialog.current?.showModal();
              }}
            >
              Move or resize for free
            </Button>
          )}
          <dialog
            ref={dialog}
            aria-labelledby="move-title"
            className="m-auto w-[95vw] max-w-3xl rounded-2xl bg-paper p-5 shadow-xl backdrop:bg-[#0c243b80] backdrop:backdrop-blur-sm"
            onClose={() => setMoving(false)}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 id="move-title" className="text-2xl font-display font-bold">
                Move or resize
              </h3>
              <Button variant="ghost" onClick={() => dialog.current?.close()}>
                Close
              </Button>
            </div>
            {active && moving && (
              <LayerPosition page={page} layer={active} onDone={() => dialog.current?.close()} />
            )}
          </dialog>
        </>
      )}
      <p className="bg-[#e3f4ed] text-[#125c50] p-3 rounded-md font-bold">
        {access.size === "1K" ? "1K test" : "High resolution"} · {access.remaining}{" "}
        {access.remaining === 1 ? "revision" : "revisions"} left for this book
      </p>
      {busy ? (
        <p role="status">Painting your changes… This can take a few minutes.</p>
      ) : access.remaining > 0 ? (
        <>
          <select
            aria-label="Illustration change"
            className="w-full rounded-lg border border-gray-300 bg-white p-2"
            value={mode}
            onChange={(e) => {
              setMode(e.target.value as Mode);
              setMessage("");
              setPrompt("");
            }}
          >
            {Object.entries(modes).map(([key, [title]]) => (
              <option key={key} value={key}>
                {title}
              </option>
            ))}
          </select>
          {mode === "cover" && access.coverUrl && (
            <Image
              unoptimized
              width={260}
              height={260}
              className="rounded-xl"
              src={access.coverUrl}
              alt="Book cover"
            />
          )}
          <p className="text-body">
            {mode === "separate"
              ? "Name a subject in the background picture to lift onto a movable layer."
              : mode === "add"
                ? "Describe a new object to place on a transparent layer."
                : mode === "cover"
                  ? "Describe a change to the front cover."
                  : active
                    ? "Describe a change to the selected layer."
                    : "Describe a change to the base picture."}
          </p>
          <textarea
            aria-label="Describe your change"
            rows={3}
            maxLength={1000}
            className="w-full rounded-lg border border-gray-300 p-2"
            placeholder={modes[mode][1]}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
          <Button className="w-full" disabled={!prompt.trim()} onClick={apply}>
            Apply · 1 revision
          </Button>
        </>
      ) : access.size === "high" ||
        process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.startsWith("pk_test_") ? (
        <BookPayment bookId={page.bookId} revision />
      ) : (
        <p>Test revisions used up.</p>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
