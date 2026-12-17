"use client";
import Image from "next/image";
import { useState, type FormEvent } from "react";
import { useQuery, useMutation, useAction } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Icon } from "@/components/wizard/planner/icons";
import { newPerson, type Person } from "@/components/wizard/planner/plan";
import { IllustrationDetails, PhotoPicker } from "@/components/wizard/planner/reference-photos";
import { AddCharacterButton, Heading, Loading } from "@/components/storybook/elements";
import {
  Artwork,
  CharacterCard,
  CharacterNotes,
  isPainting,
  portraitStatus,
} from "@/components/storybook/character-card";
import { type SavedCharacter, characterInput } from "@/components/storybook/characters";
import { Dialog, RemoveDialog } from "@/components/storybook/dialog";
import s from "@/components/storybook/story.module.css";
import l from "@/components/storybook/library.module.css";

export default function CharactersPage() {
  const cast = useQuery(api.characters.queries.getUserCharacterTemplates);
  const user = useQuery(api.auth.currentUser);
  const dismiss = useMutation(api.characters.mutations.dismissGuide);
  const saveTemplate = useAction(api.characters.mutations.saveTemplate);
  const editDetails = useMutation(api.characters.mutations.editTemplateDetails);
  const paint = useMutation(api.characters.mutations.requestPortrait);
  const remove = useMutation(api.characters.mutations.deleteCharacterTemplate);
  const [editing, setEditing] = useState<Person>();
  const [portraitId, setPortraitId] = useState<SavedCharacter["_id"]>();
  const portrait = cast?.find((entry) => entry._id === portraitId);
  const [deleting, setDeleting] = useState<SavedCharacter>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showHelp, setShowHelp] = useState(false);
  const guide = showHelp || !user?.seenCharacterGuide;
  const current = cast?.find((c) => c._id === editing?.templateId);

  const hasPhotos = !!(current?.photoUrls.length || editing?.photo);
  function close() {
    setEditing(undefined);
    setDeleting(undefined);
    setPortraitId(undefined);
    setError("");
  }
  function viewPortrait(entry: SavedCharacter) {
    setError("");
    setPortraitId(entry._id);
  }
  function hideGuide() {
    setShowHelp(false);
    if (!user?.seenCharacterGuide)
      void dismiss({}).catch(() => setError("We couldn’t save your guide preference."));
  }
  function edit(entry: SavedCharacter) {
    setPortraitId(undefined);
    setError("");
    setEditing({
      ...newPerson(),
      templateId: entry._id,
      name: entry.name,
      age: entry.age,
      pronouns: entry.pronouns,
      appearance: entry.appearance ?? "",
      illustrationNotes: entry.illustrationNotes,
      description: entry.description,
    });
  }

  async function requestPortrait(entry: SavedCharacter) {
    setError("");
    setBusy(true);
    try {
      await paint({ templateId: entry._id, restyle: !!entry.portraitId });
      setPortraitId(undefined);
    } catch {
      setError("We couldn’t start the portrait. Please try again later.");
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !editing) return;
    if (!editing.name.trim()) return setError("Give this character a name.");
    if (editing.templateId && !current)
      return setError("This character is no longer in your collection.");
    setBusy(true);
    setError("");
    try {
      const reader = { age: editing.age ?? "", pronouns: editing.pronouns ?? "" };
      if (current) {
        await editDetails({
          ...reader,
          templateId: current._id,
          name: editing.name,
          description: editing.description,
          appearance: editing.appearance,
          illustrationNotes: editing.illustrationNotes?.trim() || undefined,
        });
      } else {
        await saveTemplate({
          ...(await characterInput(editing)),
          ...reader,
          draftKey: editing.draftKey,
          paint: true,
        });
      }
      close();
    } catch {
      setError("We couldn’t save this character. Check the photos and try again.");
    } finally {
      setBusy(false);
    }
  }
  async function confirm() {
    if (!deleting || busy) return;
    setBusy(true);
    setError("");
    try {
      await remove({ templateId: deleting._id });
      close();
    } catch {
      setError("We couldn’t delete this character. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  if (!cast || user === undefined) return <Loading>Finding your characters…</Loading>;
  return (
    <>
      <div className={cast.length && !guide ? l.galleryHeader : undefined}>
        <Heading
          intro={
            cast.length
              ? "Choose a portrait to see the details or make changes."
              : "Save the little details you want to bring into your next book."
          }
        >
          My characters
        </Heading>
        <div className={l.welcome} data-guide={guide}>
          {guide && (
            <div className={l.instructions}>
              <h2 className={s.title}>Who’s coming along?</h2>
              <p>
                Start with your child, the family pet or a favorite stuffy. Give them a name, add a
                few photos or describe how they look, then share a little quirk. We’ll paint a
                watercolor portrait for their card.
              </p>
              <p>
                Pick them from <strong>My characters</strong> when you make a book. You choose who
                leads each adventure.
              </p>
              <button
                type="button"
                className={s.close}
                aria-label="Dismiss character guide"
                onClick={hideGuide}
              >
                <Icon name="close" />
              </button>
            </div>
          )}
          <div>
            <AddCharacterButton
              disabled={busy}
              onClick={() => {
                if (guide) hideGuide();
                setError("");
                setEditing({ ...newPerson(), draftKey: crypto.randomUUID() });
              }}
            />
            {!guide && (
              <button className={s.link + " " + l.guideLink} onClick={() => setShowHelp(true)}>
                How does this work?
              </button>
            )}
          </div>
        </div>
      </div>
      {error && !editing && !deleting && !portrait && (
        <p className={l.error} role="alert">
          {error}
        </p>
      )}
      <div className={l.cast}>
        {cast.map((character) => (
          <CharacterCard
            key={character._id}
            heading="h2"
            character={character}
            aria-label={"View portrait of " + character.name}
            aria-haspopup="dialog"
            onClick={() => viewPortrait(character)}
          />
        ))}
      </div>
      {portrait && (
        <Dialog
          title={portrait.name}
          busy={busy}
          onCancel={close}
          art={
            <div className={l.fullPortrait}>
              <Artwork character={portrait} />
            </div>
          }
        >
          <div className={l.profile}>
            <CharacterNotes character={portrait} />
            <div className={l.actions}>
              <button
                type="button"
                disabled={busy}
                aria-label={"Edit details for " + portrait.name}
                onClick={() => edit(portrait)}
              >
                <Icon name="edit" size={17} /> Edit details
              </button>
              <button
                type="button"
                disabled={busy}
                aria-label={"Delete " + portrait.name}
                onClick={() => {
                  setError("");
                  setPortraitId(undefined);
                  setDeleting(portrait);
                }}
              >
                Delete
              </button>
            </div>
            {portrait.portraitStatus && <p role="status">{portraitStatus(portrait)}</p>}
            {error && (
              <p className={l.error} role="alert">
                {error}
              </p>
            )}
            {!isPainting(portrait) &&
              portrait.portraitStyle !== "storybook-solo" &&
              !!(
                portrait.photoUrls.length ||
                (!portrait.portraitStyle && (portrait.appearance || portrait.illustrationNotes))
              ) && (
                <div className={l.paintPrompt}>
                  {!portrait.portraitId ? (
                    <p>
                      Use the saved name, details and any photos to paint a portrait with OpenAI.
                    </p>
                  ) : portrait.portraitStyle === "storybook" ? (
                    <p>
                      Someone else in the picture? OpenAI can paint <strong>{portrait.name}</strong>{" "}
                      alone from the saved photos and details. This replaces the portrait and keeps
                      your books the same.
                    </p>
                  ) : (
                    <div className={l.restyle}>
                      <Image
                        unoptimized
                        src="/storybloom/portrait.webp"
                        width={88}
                        height={88}
                        alt="Example cartoon style"
                      />
                      <p>
                        Want a more playful cartoon? OpenAI will use the saved references to replace
                        this portrait. Your books stay the same.
                      </p>
                    </div>
                  )}
                  <div className={s.dialogActions}>
                    {portrait.portraitId && (
                      <Button type="button" variant="ghost" disabled={busy} onClick={close}>
                        Keep this one
                      </Button>
                    )}
                    <Button
                      type="button"
                      isLoading={busy}
                      onClick={() => requestPortrait(portrait)}
                    >
                      {portrait.portraitId
                        ? portrait.portraitStyle === "storybook"
                          ? "Paint solo portrait"
                          : "Repaint as a cartoon"
                        : portrait.portraitStatus
                          ? "Try portrait again"
                          : "Paint portrait"}
                    </Button>
                  </div>
                </div>
              )}
          </div>
        </Dialog>
      )}
      {editing && (
        <Dialog
          title={editing.templateId ? "Edit details" : "Meet someone new"}
          busy={busy}
          onCancel={close}
        >
          <form className={l.create} onSubmit={save}>
            <fieldset disabled={busy}>
              {!editing.templateId && (
                <div className={l.newPhotos}>
                  <PhotoPicker
                    label="Character"
                    person={editing}
                    change={(patch) => setEditing({ ...editing, ...patch })}
                    solo
                  />
                </div>
              )}
              <div className={l.characterFields}>
                <Input
                  label="Name or nickname"
                  name="name"
                  value={editing.name}
                  maxLength={40}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  placeholder="Lennon"
                  required
                />
                <div className={l.agePair}>
                  <Input
                    label="Age (optional)"
                    value={editing.age ?? ""}
                    onChange={(e) => setEditing({ ...editing, age: e.target.value })}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={120}
                    step={1}
                    placeholder="Age in years"
                  />
                  <label>
                    Pronouns
                    <select
                      value={editing.pronouns ?? ""}
                      onChange={(e) => setEditing({ ...editing, pronouns: e.target.value })}
                    >
                      <option value="">Use name</option>
                      {["She / her", "He / him", "They / them"].map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <Input
                  label={
                    hasPhotos
                      ? "Who should we pick out of the photo? (optional)"
                      : "What do they look like? (optional)"
                  }
                  value={editing.photo ? (editing.photoNotes ?? "") : editing.appearance}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      [editing.photo ? "photoNotes" : "appearance"]: e.target.value,
                    })
                  }
                  maxLength={hasPhotos ? 160 : 400}
                  placeholder={
                    hasPhotos
                      ? "The child on the left with round glasses…"
                      : "Brown curls, freckles, round glasses…"
                  }
                />
                <IllustrationDetails
                  value={editing.illustrationNotes}
                  hasPhotos={hasPhotos}
                  onChange={(illustrationNotes) => setEditing({ ...editing, illustrationNotes })}
                />
                <Textarea
                  label="What makes them special?"
                  rows={2}
                  maxLength={500}
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  placeholder="Loves dinosaurs and makes up songs on the way to school…"
                />
              </div>
            </fieldset>
            <p className={l.portraitNotice}>
              {editing.templateId
                ? "Changes apply to future books. The photos and portrait stay the same."
                : "OpenAI uses the character’s name, details and any photos to paint one portrait. You can edit the text later."}
            </p>
            {error && <p role="alert">{error}</p>}
            <div className={s.dialogActions}>
              <Button type="button" variant="ghost" disabled={busy} onClick={close}>
                Cancel
              </Button>
              <Button type="submit" isLoading={busy}>
                {editing.templateId ? "Save changes" : "Add character"}
              </Button>
            </div>
          </form>
        </Dialog>
      )}
      {deleting && (
        <RemoveDialog
          kind="character"
          name={deleting.name}
          busy={busy}
          error={error}
          onCancel={close}
          onConfirm={confirm}
        />
      )}
    </>
  );
}
