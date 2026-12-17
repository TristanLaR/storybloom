import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import {
  characterPhotoLimit,
  detailPhotoLimit,
  detailLabelLimit,
  illustrationNotesLimit,
  photoError,
  photoTypes,
} from "../../../../convex/lib/photoLimits";
import { Icon } from "./icons";
import { type Person, type Plan, photosFor } from "./plan";
import s from "./planner.module.css";

export function IllustrationDetails({
  value,
  hasPhotos,
  onChange,
}: {
  value?: string;
  hasPhotos: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <Input
      label="Illustration details (optional)"
      placeholder="A red shirt and yellow rain boots…"
      value={value ?? ""}
      maxLength={illustrationNotesLimit}
      hint={
        hasPhotos
          ? "Mention features to keep, like a dimple or a short beard. Your notes take priority over the photos."
          : undefined
      }
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

// Local previews never pass through the Next.js image optimizer.
export function Photo({ file, alt = "Reference photo" }: { file: File; alt?: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const reader = new FileReader();
    reader.onload = () => setUrl(String(reader.result));
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);
  return url ? <Image unoptimized src={url} width={160} height={160} alt={alt} /> : null;
}

function PhotoControls({
  label,
  count,
  limit,
  add,
  solo,
}: {
  label: string;
  count: number;
  limit: number;
  add: (files: File[]) => void;
  solo: boolean;
}) {
  const [error, setError] = useState("");
  const picker = useRef<HTMLDivElement>(null);
  const onPastePhoto = useRef<((files: File[]) => void) | null>(null);
  const remaining = limit - count;

  function select(files: File[]) {
    if (!files.length) return;
    const message = files.map(photoError).find(Boolean);
    if (message) return setError(message);
    if (files.length > remaining) {
      return setError(
        remaining
          ? "Choose up to " + remaining + " more photo" + (remaining === 1 ? "." : "s.")
          : "Remove a photo to add another.",
      );
    }
    setError("");
    add(files);
  }

  // When there are multiple characters, only paste into the focused card.
  useEffect(() => {
    function paste(event: ClipboardEvent) {
      const modal = document.querySelector("dialog[open]");
      if (modal && !modal.contains(picker.current)) return;
      if (!solo && !picker.current?.closest("fieldset")?.contains(event.target as Node)) return;
      const files = Array.from(event.clipboardData?.files ?? []).filter((file) =>
        file.type.startsWith("image/"),
      );
      if (!files.length) return;
      event.preventDefault();
      select(files);
    }
    onPastePhoto.current = select;
    document.addEventListener("paste", paste);
    return () => {
      document.removeEventListener("paste", paste);
      onPastePhoto.current = null;
    };
  });

  async function pastePhoto() {
    try {
      const files: File[] = [];
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (type) files.push(new File([await item.getType(type)], "pasted-photo", { type }));
      }
      if (files.length) onPastePhoto.current?.(files);
      else setError("Copy a photo first, then paste it here.");
    } catch {
      setError("Click in a field here and press ⌘V or Ctrl+V to paste.");
    }
  }

  return (
    <div className={s.photoControls} ref={picker}>
      {remaining > 0 && (
        <>
          <label className={s.upload}>
            <Icon name="camera" size={17} />
            {count ? "Add another" : "Add photos"}
            <input
              type="file"
              multiple={remaining > 1}
              aria-label={label + " photos"}
              className="sr-only"
              accept={photoTypes.join(",")}
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                select(files);
              }}
            />
          </label>
          <button
            type="button"
            className={s.link}
            onClick={pastePhoto}
            aria-label={"Paste photo for " + label}
          >
            Paste photo
          </button>
        </>
      )}
      <small>{count ? count + " of " + limit : "Up to " + limit} photos · 2 MB each</small>
      {error && <small role="alert">{error}</small>}
    </div>
  );
}

function RemovePhoto({ label, remove }: { label: string; remove: () => void }) {
  return (
    <button type="button" aria-label={"Remove " + label} className={s.removePhoto} onClick={remove}>
      <Icon name="close" size={17} />
    </button>
  );
}

export function PhotoPicker({
  person,
  change,
  label,
  solo,
}: {
  person: Person;
  change: (patch: Partial<Person>) => void;
  label: string;
  solo: boolean;
}) {
  const photos = photosFor(person);
  function replace(files: File[]) {
    change({
      photo: files[0],
      restorePhotos: false,
      additionalPhotos: files.slice(1),
      ...(!files.length && { photoNotes: "" }),
    });
  }
  return (
    <div className={s.photo}>
      {photos.length ? (
        <div className={s.views}>
          {photos.map((file, index) => (
            <div className={s.view} key={index}>
              {index === 0 ? (
                <>
                  <Photo file={file} alt={label + " main photo"} />
                  <span>
                    <Icon name="check" size={14} /> Main
                  </span>
                </>
              ) : (
                <button
                  type="button"
                  className={s.promote}
                  aria-label={"Make " + label + " photo " + (index + 1) + " the main photo"}
                  onClick={() => replace([file, ...photos.filter((_, i) => i !== index)])}
                >
                  <Photo file={file} alt="" />
                </button>
              )}
              <RemovePhoto
                label={label + " photo " + (index + 1)}
                remove={() => replace(photos.filter((_, i) => i !== index))}
              />
            </div>
          ))}
        </div>
      ) : (
        <Image src="/storybloom/portrait.webp" width={132} height={132} alt="" unoptimized />
      )}
      <div className={s.photoTools}>
        <PhotoControls
          key={photos.length}
          label={label}
          solo={solo}
          count={photos.length}
          limit={characterPhotoLimit}
          add={(files) => replace([...photos, ...files])}
        />
        {photos.length < characterPhotoLimit && (
          <small>More angles help us get the little details right.</small>
        )}
        {photos.length > 1 && <small>Tap a photo to make it the main one.</small>}
      </div>
    </div>
  );
}

export function DetailPhotos({
  plan,
  update,
  editCast,
}: {
  plan: Plan;
  update: (patch: Partial<Plan>) => void;
  editCast: () => void;
}) {
  const photos = plan.detailPhotos ?? [];
  return (
    <div className={s.storyPhotos}>
      <h3>
        Photos for the illustrator <span>(optional)</span>
      </h3>
      <p>
        Show a favorite room, toy or keepsake. If the toy plays a role,{" "}
        <button className={s.link} type="button" id="cast-link" onClick={editCast}>
          add it to the cast instead
        </button>
        .
      </p>
      {photos.map(({ file, label }, index) => (
        <div key={index} className={s.storyPhoto}>
          <div className={s.view}>
            <Photo file={file} alt={"Story detail " + (index + 1)} />
            <RemovePhoto
              label={"story photo " + (index + 1)}
              remove={() => update({ detailPhotos: photos.filter((_, i) => i !== index) })}
            />
          </div>
          <label className={s.field}>
            What should we match?
            <input
              required
              pattern=".*\S.*"
              value={label}
              maxLength={detailLabelLimit}
              placeholder="The quilt with yellow stars"
              onChange={(e) =>
                update({
                  detailPhotos: photos.map((item, i) =>
                    i === index ? { file, label: e.target.value } : item,
                  ),
                })
              }
            />
          </label>
        </div>
      ))}
      <PhotoControls
        key={photos.length}
        label="Story detail"
        solo
        count={photos.length}
        limit={detailPhotoLimit}
        add={(files) =>
          update({ detailPhotos: [...photos, ...files.map((file) => ({ file, label: "" }))] })
        }
      />
    </div>
  );
}
