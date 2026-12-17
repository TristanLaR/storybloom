"use client";

import { useState } from "react";
import Image from "next/image";
import { usePaginatedQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { Dialog } from "./dialog";
import s from "./story.module.css";
import l from "./library.module.css";

const labels = {
  title: "Title suggestion",
  story: "Story draft",
  portrait: "Portrait",
  cover: "Cover",
  illustration: "Illustration",
  artReview: "Illustration review",
};

export function CreationHistory() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className={s.link} onClick={() => setOpen(true)}>
        Creation history
      </button>
      {open && (
        <Dialog title="Creation history" onCancel={() => setOpen(false)}>
          <Versions />
        </Dialog>
      )}
    </>
  );
}

function Versions() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.drafts.history,
    {},
    { initialNumItems: 12 },
  );
  return (
    <div className={l.versions}>
      {results.map((item) => (
        <article key={item._id}>
          <h3>{item.title}</h3>
          <small>
            {labels[item.kind]} · {new Date(item._creationTime).toLocaleString()}
          </small>
          {item.urls.map(
            (url, i) =>
              url && (
                <a
                  key={i}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={"Open " + labels[item.kind] + " in a new tab"}
                >
                  <Image
                    unoptimized
                    loading="lazy"
                    width={400}
                    height={400}
                    src={url}
                    alt={item.title}
                  />
                </a>
              ),
          )}
          {item.text && item.text !== item.title && (
            <details>
              <summary>Read {labels[item.kind].toLowerCase()}</summary>
              <p>{item.text}</p>
            </details>
          )}
        </article>
      ))}
      {status === "CanLoadMore" ? (
        <button className={s.link} onClick={() => loadMore(12)}>
          Show earlier creations
        </button>
      ) : status === "Exhausted" ? (
        !results.length && (
          <p>Your next title suggestion, story or illustration will appear here.</p>
        )
      ) : (
        <p role="status">Loading creations…</p>
      )}
    </div>
  );
}
