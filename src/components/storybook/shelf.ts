import type { Doc } from "../../../convex/_generated/dataModel";

type ShelfBook = Pick<
  Doc<"books">,
  "_id" | "status" | "awaitingApproval" | "coverImageId" | "coverSize"
>;

// The renderer leaves a completed book editable with status "draft".
// Story review and art in progress take precedence over any previous cover.
export function shelfEntry(book: ShelfBook) {
  const path = "/book/" + book._id;
  const resume = path + "/generating";
  if (book.awaitingApproval) return { href: resume, label: "Review story", ready: false };
  if (book.status === "generating") return { href: resume, label: "Creating", ready: false };
  if (book.status === "setup") return { href: resume, label: "Started", ready: false };
  if (book.status === "ordered") return { href: path, label: "Ordered", ready: true };
  if (book.status === "finalized" || (book.coverImageId && book.coverSize))
    return { href: path, label: "Ready", ready: true };
  return { href: path, label: "Draft", ready: false };
}
