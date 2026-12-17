"use client";

import { use, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useAction, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../../../../../convex/_generated/api";
import type { Id } from "../../../../../../convex/_generated/dataModel";
import {
  destinations,
  hardcover,
  printEstimate,
  shippingLabels,
} from "../../../../../../convex/lulu/product";
import { hardcoverEstimate, usd } from "../../../../../../convex/lib/pricing";
import { Heading, Loading, PageState, BookLink } from "@/components/storybook/elements";
import { BookCover } from "@/components/wizard/planner/book-workspace";
import { Icon } from "@/components/wizard/planner/icons";
import s from "@/components/storybook/story.module.css";
import o from "@/components/order/print.module.css";

type Preview = NonNullable<FunctionReturnType<typeof api.orders.queries.hardcoverPreview>>;
type Shipping = FunctionReturnType<typeof api.lulu.actions.calculateShippingOptions>;
type Quote = FunctionReturnType<typeof api.lulu.actions.calculatePrintCost>;
type Proof = FunctionReturnType<typeof api.lulu.actions.checkPrintFiles>;

const deliveryDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const validationText = {
  passed: "Passed",
  wrongCount: "Check the page count",
  invalid: "Needs changes",
  timeout: "Still processing. Check again later.",
};
function Files({ bookId, book }: { bookId: string; book: Preview }) {
  const check = useAction(api.lulu.actions.checkPrintFiles);
  const [result, setResult] = useState<Proof>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function validate() {
    setBusy(true);
    setError("");
    setResult(undefined);
    try {
      setResult(await check({ bookId: bookId as Id<"books"> }));
    } catch {
      setError(
        "We couldn’t check the files. Try again after checking your artwork and connection.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={o.files}>
      <h3>Print files</h3>
      {!book.illustrated ? (
        <p>Finish the cover and all illustrations before checking the PDFs.</p>
      ) : !book.canCheck ? (
        <p>
          Lulu needs sandbox credentials and a public HTTPS address to check the PDFs. Local files
          stay here.
        </p>
      ) : (
        <>
          <p>
            This sends your illustrated interior and cover PDFs to Lulu’s sandbox for a format
            check. It won’t place an order.
          </p>
          <button className={s.link} disabled={busy} onClick={validate}>
            {busy ? "Preparing and checking PDFs…" : "Check PDFs with Lulu"}
          </button>
          {error && <p role="alert">{error}</p>}
          {result && (
            <div role="status">
              <p>
                <a
                  href={result.interiorUrl}
                  className={s.link}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Interior PDF
                </a>{" "}
                · {validationText[result.interior]}
              </p>
              <p>
                <a
                  href={result.coverUrl}
                  className={s.link}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Cover PDF
                </a>{" "}
                · {validationText[result.cover]}
              </p>
              {result.lowResolution && (
                <p>Some artwork is below 300 pixels per inch and may look soft in print.</p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Estimates({ book, bookId }: { book: Preview; bookId: string }) {
  const getShipping = useAction(api.lulu.actions.calculateShippingOptions);
  const getQuote = useAction(api.lulu.actions.calculatePrintCost);
  const [quantity, setQuantity] = useState(1);
  const [destination, setDestination] = useState(0);
  const [options, setOptions] = useState<Shipping>();
  const [level, setLevel] = useState("");
  const [quote, setQuote] = useState<Quote>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const args = { bookId, quantity, destination };
  function reset() {
    setOptions(undefined);
    setLevel("");
    setQuote(undefined);
    setError("");
  }
  async function update() {
    setBusy(true);
    setError("");
    try {
      if (options?.length && book.configured) {
        setQuote(await getQuote({ ...args, level }));
      } else {
        const methods = await getShipping(args);
        setOptions(methods);
        setLevel(methods[0]?.level ?? "");
        if (!methods.length)
          setError("No delivery options for this destination. Try a different one.");
      }
    } catch (e) {
      setError(
        e instanceof ConvexError
          ? String(e.data)
          : "Lulu is unavailable right now. Try again shortly.",
      );
    } finally {
      setBusy(false);
    }
  }
  const format = (n: number) =>
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: quote?.currency ?? "USD",
    }).format(n / 100);
  const printing = printEstimate(book.pageCount, quantity);
  const chosen = options?.find((option) => option.level === level);
  const rows: [string, string][] = quote
    ? [
        ["Printing", format(quote.printing)],
        ["Delivery", format(quote.shipping)],
        ["Fees", format(quote.fees)],
        ["Tax", format(quote.tax)],
        ["Lulu total · " + quote.currency, format(quote.total)],
      ]
    : [
        ["Printing · " + quantity + (quantity === 1 ? " copy" : " copies"), usd(printing)],
        ["Delivery", chosen?.shipping != null ? usd(chosen.shipping) : "To be confirmed"],
        ["Estimated subtotal · USD", usd(printing + (chosen?.shipping ?? 0))],
      ];
  return (
    <section className={s.paper + " " + o.cost}>
      <h2 className={s.title}>Lulu print estimate</h2>
      <p>Try a sample destination. Your name, address and story stay out of the quote.</p>
      <fieldset disabled={busy}>
        <div className={o.controls}>
          <label>
            Copies
            <select
              value={quantity}
              onChange={(e) => {
                setQuantity(Number(e.target.value));
                reset();
              }}
            >
              {Array.from({ length: hardcover.maxCopies }, (_, i) => (
                <option key={i + 1}>{i + 1}</option>
              ))}
            </select>
          </label>
          <label>
            Sample destination
            <select
              value={destination}
              onChange={(e) => {
                setDestination(Number(e.target.value));
                reset();
              }}
            >
              {destinations.map((place, i) => (
                <option key={place.label} value={i}>
                  {place.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!!options?.length && (
          <label>
            Delivery method
            <select
              value={level}
              onChange={(e) => {
                setLevel(e.target.value);
                setQuote(undefined);
                setError("");
              }}
            >
              {options.map((method) => (
                <option key={method.level} value={method.level}>
                  {shippingLabels[method.level]}
                  {method.shipping != null ? " · " + usd(method.shipping) : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        {chosen && (
          <p>
            {chosen.tracked ? "Tracked" : "Tracking unavailable"}
            {chosen.min &&
              chosen.max &&
              " · " + deliveryDate.formatRange(new Date(chosen.min), new Date(chosen.max))}
          </p>
        )}
      </fieldset>
      <dl aria-live="polite">
        {rows.map(([label, amount]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{amount}</dd>
          </div>
        ))}
      </dl>
      <p className={o.note}>
        {quote
          ? "Sandbox estimate only. Your retail price may differ."
          : "Based on Lulu’s published print rates. Fees and tax are excluded."}
      </p>
      {quote?.addressWarning && (
        <p role="alert">
          Lulu suggested a correction for this sample address. The estimate may change.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {chosen && !book.configured ? (
        <p className={o.note}>
          Connect Lulu sandbox credentials for a full quote with fees and tax.
        </p>
      ) : (
        !quote && (
          <button className={s.button} onClick={update} disabled={busy}>
            {busy ? "Checking with Lulu…" : chosen ? "Get full estimate" : "Check delivery options"}
            <Icon name="next" size={20} />
          </button>
        )
      )}
      {!book.sample && <Files book={book} bookId={bookId} />}
    </section>
  );
}

export default function OrderPage({ params }: { params: Promise<{ bookId: string }> }) {
  const { bookId } = use(params);
  const book = useQuery(api.orders.queries.hardcoverPreview, { bookId });
  if (book === undefined) return <Loading>Opening your hardcover preview…</Loading>;
  if (!book)
    return (
      <PageState title="We couldn’t find this book">
        <BookLink href="/dashboard">Back to my books</BookLink>
      </PageState>
    );
  const valid = book.pageCount >= hardcover.minPages && book.pageCount <= hardcover.maxPages;
  return (
    <>
      <Heading
        intro={
          book.sandbox
            ? "Try the Lulu sandbox. No payments, orders or printing."
            : "Your hardcover includes the digital book. Print orders are currently closed."
        }
      >
        Hardcover preview
      </Heading>
      <div className={o.preview} data-single={!book.sandbox}>
        <section className={o.book}>
          <div className={o.art}>
            {book.coverUrl && !book.sample ? (
              <BookCover title={book.title} cover={book.coverUrl} byline={book.byline} />
            ) : (
              <div className={o.sampleArt}>
                <Image
                  unoptimized
                  width={330}
                  height={330}
                  alt=""
                  src={book.coverUrl || "/storybloom/hardcover.webp"}
                />
                {book.coverUrl && <strong>{book.title}</strong>}
              </div>
            )}
          </div>
          {!book.coverUrl && <h2 className={s.title}>{book.title}</h2>}
          <p>{book.pageCount} pages · 8½ × 8½ inches</p>
          <p>Premium color · Matte hardcover</p>
          <p className={o.bundle}>
            Hardcover + digital book
            <br />
            <strong>{hardcoverEstimate} USD</strong> per book (estimated)
          </p>
        </section>
        {book.sandbox &&
          (valid ? (
            <Estimates key={bookId + ":" + book.pageCount} book={book} bookId={bookId} />
          ) : (
            <PageState title="Check your page count">
              <p>Square hardcovers need 24 to 800 pages.</p>
            </PageState>
          ))}
      </div>
      <Link className={s.link + " " + o.back} href={book.sample ? "/dashboard" : "/book/" + bookId}>
        <Icon name="back" size={19} />
        {book.sample ? "Back to my books" : "Back to your book"}
      </Link>
    </>
  );
}
