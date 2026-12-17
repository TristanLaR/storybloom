import Image from "next/image";
import { BookCover } from "./book-workspace";
import { sampleArt } from "./checkout-cover";
import { FieldError } from "./fields";
import { Photo } from "./reference-photos";
import { Icon } from "./icons";
import { PortraitPainting } from "@/components/storybook/portrait-painting";
import { type Plan, type Problem, steps, styles, bookTitle, summary, photosFor } from "./plan";
import { dedicationLimit } from "../../../../convex/lib/bookLayout";
import { PRICING, usd } from "../../../../convex/lib/pricing";
import s from "./planner.module.css";

type Props = { plan: Plan; update: (patch: Partial<Plan>) => void };

function CoverProgress({ plan }: { plan: Plan }) {
  return (
    <div className={s.coverProgress} role="status" aria-live="polite">
      <div className={s.painting} aria-hidden="true">
        <PortraitPainting />
      </div>
      <h2>{bookTitle(plan)}</h2>
      <p>Illustrating in {plan.style.toLowerCase()}</p>
    </div>
  );
}

export function DetailsStep({
  plan,
  update,
  suggest,
  author,
  busy,
  problem,
}: Props & {
  problem?: Problem;
  suggest: () => void;
  author?: string;
  busy: "title" | "cover" | "story" | null;
}) {
  if (busy === "cover") return <CoverProgress plan={plan} />;
  return (
    <div className={`${s.narrow} ${s.panel} ${s.titlePanel}`}>
      <Image unoptimized src="/storybloom/hardcover.webp" width={368} height={368} alt="" />
      <fieldset disabled={!!busy}>
        <div className={s.personFields}>
          <FieldError problem={problem} field="cover" />
          <FieldError problem={problem} field="title" target="book-title" />
          <label className={s.field}>
            Book title
            <input
              id="book-title"
              maxLength={80}
              value={plan.title}
              onChange={(e) => update({ title: e.target.value })}
            />
          </label>
          <button type="button" className={s.suggest} disabled={!plan.agreed} onClick={suggest}>
            {busy === "title" ? <span className={s.spinner} /> : <Icon name="magic" size={18} />}
            {busy === "title"
              ? "Thinking of a title…"
              : plan.title.trim()
                ? "Suggest another title"
                : "Suggest a title with AI"}
          </button>
          <label className={s.field}>
            Author <span>(optional)</span>
            <input
              maxLength={60}
              value={plan.author}
              placeholder="Your name"
              onChange={(e) => update({ author: e.target.value })}
            />
          </label>
          {author && !plan.author && (
            <button
              type="button"
              className={s.suggest}
              onClick={() => update({ author: author.slice(0, 60) })}
            >
              Use my name, {author}
            </button>
          )}
          <label className={s.field}>
            Dedication <span>(optional)</span>
            <textarea
              rows={2}
              maxLength={dedicationLimit}
              value={plan.dedication}
              placeholder="For all the places we’ll go together…"
              onChange={(e) => update({ dedication: e.target.value })}
            />
            <small>Appears on the last page. You can edit it later.</small>
          </label>
        </div>
      </fieldset>
    </div>
  );
}

function Cover({
  plan,
  update,
  cover,
  customize,
  openDraft,
}: Props & { cover: string; customize: () => void; openDraft?: () => void }) {
  const images = sampleArt(plan);
  const labels = { genre: "Book type", world: "Setting", style: "Art style" };
  const title = bookTitle(plan);
  return (
    <div className={s.coverArea}>
      <div className={s.cover}>
        <BookCover
          title={title}
          cover={cover || images[plan.coverArt]}
          byline={
            plan.author.trim() ? "By " + plan.author.trim() : "For " + plan.cast[0].name.trim()
          }
        />
      </div>
      {plan.dedication.trim() && (
        <blockquote className={s.dedication}>“{plan.dedication.trim()}”</blockquote>
      )}
      {!cover && (
        <>
          <fieldset className={s.artChoices}>
            <legend>Sample cover pictures</legend>
            {(Object.keys(images) as (keyof typeof images)[]).map((key) => (
              <button
                type="button"
                key={key}
                aria-pressed={plan.coverArt === key}
                aria-label={labels[key] + " cover picture"}
                onClick={() => update({ coverArt: key })}
              >
                <Image unoptimized src={images[key]} width={88} height={44} alt="" />
                {plan.coverArt === key && <Icon name="check" size={18} />}
              </button>
            ))}
          </fieldset>
          <button type="button" className={s.customize} onClick={customize}>
            <Icon name="magic" size={17} /> Set up an AI cover
          </button>
        </>
      )}
      <p className={s.note}>
        {cover ? (
          <>
            This is your book’s cover.{" "}
            <a href={cover} className={s.link} download={title + " - cover art.jpg"}>
              Download artwork
            </a>
          </>
        ) : (
          "This is sample art. We’ll draw your cover after you approve the story."
        )}
      </p>
      {openDraft && (
        <button type="button" className={s.primary} onClick={openDraft}>
          <Icon name="edit" size={17} /> Open story draft
        </button>
      )}
      <button className={openDraft ? s.customize : s.primary} type="submit">
        Continue to checkout · {usd(PRICING.generation)}
        <Icon name="next" size={22} />
      </button>
    </div>
  );
}

export function ReviewStep({
  plan,
  update,
  edit,
  cover,
  openDraft,
}: Props & { openDraft?: () => void; cover: string; edit: (step: number) => void }) {
  return (
    <div className={s.review}>
      <Cover
        openDraft={openDraft}
        plan={plan}
        update={update}
        cover={cover}
        customize={() => edit(5)}
      />
      <div className={s.panel}>
        {[
          ...summary(plan),
          [
            [bookTitle(plan), plan.author.trim() && "by " + plan.author.trim()]
              .filter(Boolean)
              .join(" "),
            plan.dedication.trim() && "“" + plan.dedication.trim() + "”",
          ].filter(Boolean),
        ].map((lines, i) => (
          <div key={steps[i]} className={s.summary}>
            <div className={s.row}>
              <h2>{steps[i]}</h2>
              <button
                type="button"
                className={s.link}
                aria-label={`Edit ${steps[i]}`}
                onClick={() => edit(i)}
              >
                <Icon name="edit" size={16} />
                Edit
              </button>
            </div>
            {lines.map((line, j) => (
              <div key={j} className={s.detail}>
                {i === 1 && plan.cast[j].photo && (
                  <div className={s.reviewPhotos}>
                    {photosFor(plan.cast[j]).map((file, view) => (
                      <Photo
                        key={view}
                        file={file}
                        alt={plan.cast[j].name + (view ? " photo " + (view + 1) : " main photo")}
                      />
                    ))}
                  </div>
                )}
                {i === 4 && (
                  <Image
                    src={`/storybloom/wizard/style-${styles.indexOf(plan.style)}.webp`}
                    width={82}
                    height={41}
                    unoptimized
                    alt=""
                  />
                )}
                <p>{line}</p>
              </div>
            ))}
            {i === 3 &&
              plan.detailPhotos?.map(({ file, label }, index) => (
                <div key={index} className={s.detail}>
                  <Photo file={file} alt="" />
                  <p>{label}</p>
                </div>
              ))}
          </div>
        ))}
      </div>
    </div>
  );
}
