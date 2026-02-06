"use client";

import { useState, useMemo, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Id } from "../../../../convex/_generated/dataModel";

interface Book {
  _id: Id<"books">;
  title: string;
  status: "setup" | "generating" | "draft" | "finalized" | "ordered";
  artStyle: "watercolor" | "cartoon" | "classic" | "whimsical" | "pastel" | "bold";
  coverImageId?: Id<"_storage">;
  authorName?: string;
  createdAt: number;
  updatedAt: number;
}

function formatDate(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    return "Today";
  } else if (diffDays === 1) {
    return "Yesterday";
  } else if (diffDays < 7) {
    return `${diffDays} days ago`;
  } else {
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
    });
  }
}

const STATUS_CONFIG: Record<
  Book["status"],
  { label: string; color: string; bgColor: string; icon: string }
> = {
  setup: {
    label: "Setup",
    color: "text-gray-600",
    bgColor: "bg-gray-100",
    icon: "⚙️",
  },
  generating: {
    label: "Creating",
    color: "text-amber-700",
    bgColor: "bg-gradient-to-r from-amber-100 to-orange-100",
    icon: "✨",
  },
  draft: {
    label: "Draft",
    color: "text-primary-700",
    bgColor: "bg-primary-100",
    icon: "📝",
  },
  finalized: {
    label: "Ready!",
    color: "text-success-700",
    bgColor: "bg-success-100",
    icon: "🎉",
  },
  ordered: {
    label: "Ordered",
    color: "text-accent-700",
    bgColor: "bg-accent-100",
    icon: "📦",
  },
};

type SortOption = "newest" | "oldest" | "title";
type FilterOption = "all" | Book["status"];

function BookActionsMenu({
  book,
  onDuplicate,
  onDelete,
}: {
  book: Book;
  onDuplicate: (bookId: Id<"books">) => void;
  onDelete: (bookId: Id<"books">) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();

  const handleAction = (action: () => void) => {
    setIsOpen(false);
    action();
  };

  return (
    <div className="relative">
      <button
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsOpen(!isOpen);
        }}
        className="p-2 rounded-xl bg-white/90 backdrop-blur-sm hover:bg-white text-gray-500 hover:text-gray-700
          shadow-sm hover:shadow transition-all"
        aria-label="Book actions"
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z"
          />
        </svg>
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsOpen(false);
            }}
          />
          <div className="absolute right-0 top-full mt-2 w-52 bg-white rounded-2xl shadow-xl border border-gray-100 z-20 py-2 overflow-hidden">
            {/* Edit / Continue */}
            {(book.status === "draft" || book.status === "setup") && (
              <button
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleAction(() => router.push(`/book/${book._id}`));
                }}
                className="w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-primary-50 hover:text-primary-700
                  flex items-center gap-3 transition-colors"
              >
                <span className="text-lg">✏️</span>
                Continue Editing
              </button>
            )}

            {/* View / Download PDF */}
            {book.status === "finalized" && (
              <>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleAction(() => router.push(`/book/${book._id}`));
                  }}
                  className="w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-primary-50 hover:text-primary-700
                    flex items-center gap-3 transition-colors"
                >
                  <span className="text-lg">👁️</span>
                  View Book
                </button>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleAction(() => {
                      // TODO: Implement PDF download
                      console.log("Download PDF for:", book._id);
                    });
                  }}
                  className="w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-primary-50 hover:text-primary-700
                    flex items-center gap-3 transition-colors"
                >
                  <span className="text-lg">📥</span>
                  Download PDF
                </button>
              </>
            )}

            {/* Order / Reorder */}
            {book.status === "finalized" && (
              <button
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleAction(() => router.push(`/book/${book._id}/order`));
                }}
                className="w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-primary-50 hover:text-primary-700
                  flex items-center gap-3 transition-colors"
              >
                <span className="text-lg">🛒</span>
                Order Print
              </button>
            )}

            {book.status === "ordered" && (
              <button
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleAction(() => router.push(`/book/${book._id}/order`));
                }}
                className="w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-primary-50 hover:text-primary-700
                  flex items-center gap-3 transition-colors"
              >
                <span className="text-lg">🔄</span>
                Reorder Print
              </button>
            )}

            <div className="my-1 border-t border-gray-100" />

            {/* Duplicate */}
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleAction(() => onDuplicate(book._id));
              }}
              className="w-full px-4 py-2.5 text-left text-sm text-gray-700 hover:bg-gray-50
                flex items-center gap-3 transition-colors"
            >
              <span className="text-lg">📋</span>
              Duplicate
            </button>

            {/* Delete */}
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleAction(() => onDelete(book._id));
              }}
              className="w-full px-4 py-2.5 text-left text-sm text-red-600 hover:bg-red-50
                flex items-center gap-3 transition-colors"
            >
              <span className="text-lg">🗑️</span>
              Delete
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function BookCard({
  book,
  onDuplicate,
  onDelete,
}: {
  book: Book;
  onDuplicate: (bookId: Id<"books">) => void;
  onDelete: (bookId: Id<"books">) => void;
}) {
  const status = STATUS_CONFIG[book.status];
  const href =
    book.status === "setup"
      ? `/book/new?bookId=${book._id}`
      : book.status === "generating"
      ? `/book/${book._id}/generating`
      : `/book/${book._id}`;

  return (
    <Link
      href={href}
      className="group card-interactive overflow-hidden"
    >
      {/* Cover Image */}
      <div className="aspect-[4/5] bg-gradient-to-br from-gray-100 via-gray-50 to-white relative overflow-hidden">
        {book.coverImageId ? (
          <CoverImage coverImageId={book.coverImageId} title={book.title} />
        ) : (
          <div className="w-full h-full flex items-center justify-center p-6">
            <div className="text-center">
              <div className="w-20 h-24 mx-auto mb-4 rounded-lg bg-gradient-to-br from-primary-200 to-accent-200
                shadow-md relative overflow-hidden group-hover:scale-105 transition-transform duration-300">
                <div className="absolute inset-1 bg-white/90 rounded-r-md flex items-center justify-center">
                  <svg
                    className="w-8 h-8 text-primary-400"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={1.5}
                      d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
                    />
                  </svg>
                </div>
              </div>
              <span className="text-xs text-gray-400 capitalize font-medium">
                {book.artStyle} style
              </span>
            </div>
          </div>
        )}

        {/* Status Badge */}
        <div className="absolute top-3 left-3">
          <span
            className={cn(
              "px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 shadow-sm",
              status.bgColor,
              status.color
            )}
          >
            <span>{status.icon}</span>
            {status.label}
          </span>
        </div>

        {/* Actions Menu */}
        <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
          <BookActionsMenu book={book} onDuplicate={onDuplicate} onDelete={onDelete} />
        </div>

        {/* Generating Animation */}
        {book.status === "generating" && (
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/30 to-transparent flex items-end justify-center pb-8">
            <div className="text-center text-white">
              <div className="flex items-center gap-2 mb-2">
                <span className="animate-bounce">✨</span>
                <span className="text-sm font-medium">Creating magic...</span>
                <span className="animate-bounce delay-150">✨</span>
              </div>
              <div className="w-32 h-1.5 bg-white/30 rounded-full overflow-hidden">
                <div className="h-full bg-white rounded-full animate-pulse w-2/3" />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Book Info */}
      <div className="p-4">
        <h3 className="font-semibold text-gray-900 truncate group-hover:text-primary-600 transition-colors text-lg">
          {book.title}
        </h3>
        {book.authorName && (
          <p className="text-sm text-gray-500 truncate mt-0.5">by {book.authorName}</p>
        )}
        <p className="text-xs text-gray-400 mt-2 flex items-center gap-1">
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Updated {formatDate(book.updatedAt)}
        </p>
      </div>
    </Link>
  );
}

function CoverImage({ coverImageId, title }: { coverImageId: Id<"_storage">; title: string }) {
  // We'd need to get the URL from storage - for now show placeholder
  // In a real implementation, we'd use useQuery to get the storage URL
  return (
    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary-100 to-accent-100">
      <span className="text-4xl">📖</span>
    </div>
  );
}

function CreateBookCard() {
  return (
    <Link
      href="/book/new"
      className="group card-playful overflow-hidden flex flex-col"
    >
      <div className="aspect-[4/5] flex items-center justify-center bg-gradient-to-br from-primary-50 via-accent-50 to-warm-50">
        <div className="text-center p-6">
          <div className="w-20 h-20 mx-auto bg-gradient-to-br from-primary-500 to-accent-500 rounded-2xl
            flex items-center justify-center mb-4 shadow-lg group-hover:shadow-xl group-hover:scale-110
            transition-all duration-300">
            <svg
              className="w-10 h-10 text-white"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 4v16m8-8H4"
              />
            </svg>
          </div>
          <h3 className="font-bold text-gray-900 group-hover:text-primary-600 transition-colors text-lg">
            Create New Book
          </h3>
          <p className="text-sm text-gray-500 mt-2">
            Start a new magical adventure
          </p>
        </div>
      </div>
      <div className="p-4 border-t border-gray-100/50">
        <div className="flex items-center justify-center gap-2 text-primary-600 font-medium">
          <span>Get started</span>
          <svg className="w-4 h-4 group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
          </svg>
        </div>
      </div>
    </Link>
  );
}

function EmptyState() {
  return (
    <div className="text-center py-16 px-4">
      <div className="max-w-md mx-auto">
        {/* Playful illustration */}
        <div className="relative w-48 h-48 mx-auto mb-8">
          <div className="absolute inset-0 bg-gradient-to-br from-primary-100 to-accent-100 rounded-full animate-pulse" />
          <div className="absolute inset-4 bg-white rounded-full flex items-center justify-center shadow-lg">
            <div className="text-6xl">📚</div>
          </div>
          {/* Floating sparkles */}
          <div className="absolute top-2 right-2 text-2xl animate-bounce">✨</div>
          <div className="absolute bottom-4 left-0 text-xl animate-bounce delay-150">⭐</div>
          <div className="absolute top-1/2 -right-2 text-lg animate-bounce delay-300">🌟</div>
        </div>

        <h2 className="text-display text-3xl text-gray-900 mb-3">
          Your Library Awaits!
        </h2>
        <p className="text-gray-600 text-lg leading-relaxed mb-8">
          Create your first personalized children&apos;s book with custom characters
          and watch the magic unfold!
        </p>
        <Link href="/book/new">
          <Button variant="magical" size="lg">
            <span className="mr-2">✨</span>
            Create Your First Book
            <svg
              className="w-5 h-5 ml-2"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M17 8l4 4m0 0l-4 4m4-4H3"
              />
            </svg>
          </Button>
        </Link>
      </div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
      {[1, 2, 3, 4].map((i) => (
        <div
          key={i}
          className="bg-white rounded-2xl border border-gray-100 overflow-hidden animate-pulse shadow-sm"
        >
          <div className="aspect-[4/5] bg-gradient-to-br from-gray-100 to-gray-50" />
          <div className="p-4 space-y-3">
            <div className="h-5 bg-gray-200 rounded-lg w-3/4" />
            <div className="h-4 bg-gray-100 rounded-lg w-1/2" />
            <div className="h-3 bg-gray-100 rounded-lg w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

function DeleteConfirmationModal({
  bookTitle,
  onConfirm,
  onCancel,
  isDeleting,
}: {
  bookTitle: string;
  onConfirm: () => void;
  onCancel: () => void;
  isDeleting: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative bg-white rounded-3xl shadow-2xl max-w-md w-full p-8 animate-slide-up-fade">
        <div className="text-center mb-6">
          <div className="w-16 h-16 mx-auto bg-red-100 rounded-2xl flex items-center justify-center mb-4">
            <span className="text-3xl">🗑️</span>
          </div>
          <h3 className="text-xl font-bold text-gray-900 mb-2">Delete Book?</h3>
          <p className="text-gray-600">
            Are you sure you want to delete &quot;{bookTitle}&quot;? This can&apos;t be undone.
          </p>
        </div>
        <div className="flex gap-3">
          <Button variant="outline" onClick={onCancel} className="flex-1" disabled={isDeleting}>
            Keep It
          </Button>
          <Button variant="destructive" onClick={onConfirm} className="flex-1" disabled={isDeleting}>
            {isDeleting ? "Deleting..." : "Delete"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function FilterSortBar({
  filter,
  sort,
  onFilterChange,
  onSortChange,
  bookCount,
}: {
  filter: FilterOption;
  sort: SortOption;
  onFilterChange: (filter: FilterOption) => void;
  onSortChange: (sort: SortOption) => void;
  bookCount: number;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-white/80 backdrop-blur-sm rounded-2xl border border-gray-100 shadow-sm">
      <div className="flex items-center gap-2">
        <span className="text-sm text-gray-500">{bookCount} book{bookCount !== 1 ? 's' : ''}</span>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {/* Filter Pills */}
        <div className="flex items-center gap-1 p-1 bg-gray-100 rounded-xl">
          {[
            { value: "all", label: "All" },
            { value: "draft", label: "📝 Drafts" },
            { value: "finalized", label: "🎉 Ready" },
            { value: "ordered", label: "📦 Ordered" },
          ].map((option) => (
            <button
              key={option.value}
              onClick={() => onFilterChange(option.value as FilterOption)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-sm font-medium transition-all",
                filter === option.value
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        {/* Sort Dropdown */}
        <select
          value={sort}
          onChange={(e) => onSortChange(e.target.value as SortOption)}
          className="text-sm border-0 bg-gray-100 rounded-xl py-2 pl-3 pr-8 text-gray-700 font-medium
            focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 cursor-pointer"
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
          <option value="title">Title (A-Z)</option>
        </select>
      </div>
    </div>
  );
}

function StatsCards({ books }: { books: Book[] }) {
  const stats = [
    {
      label: "Total Books",
      value: books.length,
      icon: "📚",
      gradient: "from-primary-500 to-primary-600",
    },
    {
      label: "In Progress",
      value: books.filter((b) => b.status === "draft" || b.status === "setup").length,
      icon: "📝",
      gradient: "from-blue-500 to-blue-600",
    },
    {
      label: "Ready to Print",
      value: books.filter((b) => b.status === "finalized").length,
      icon: "🎉",
      gradient: "from-success-500 to-success-600",
    },
    {
      label: "Ordered",
      value: books.filter((b) => b.status === "ordered").length,
      icon: "📦",
      gradient: "from-accent-500 to-accent-600",
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
      {stats.map((stat) => (
        <div
          key={stat.label}
          className="relative overflow-hidden bg-white rounded-2xl border border-gray-100 p-4 shadow-sm
            hover:shadow-md transition-shadow"
        >
          <div className="flex items-start justify-between">
            <div>
              <p className="text-3xl font-bold text-gray-900">{stat.value}</p>
              <p className="text-sm text-gray-500 mt-1">{stat.label}</p>
            </div>
            <div className={cn(
              "w-10 h-10 rounded-xl bg-gradient-to-br flex items-center justify-center text-lg shadow-sm",
              stat.gradient
            )}>
              <span className="brightness-0 invert">{stat.icon}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function DashboardPage() {
  const booksData = useQuery(api.books.queries.listUserBooks);
  const deleteBookMutation = useMutation(api.books.mutations.deleteBook);
  const duplicateBookMutation = useMutation(api.books.mutations.duplicateBook);

  const [filter, setFilter] = useState<FilterOption>("all");
  const [sort, setSort] = useState<SortOption>("newest");
  const [deleteModal, setDeleteModal] = useState<{ bookId: Id<"books">; title: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const isLoading = booksData === undefined;
  const books: Book[] = (booksData || []) as Book[];

  // Filter and sort books
  const filteredAndSortedBooks = useMemo(() => {
    let result = [...books];

    // Filter
    if (filter !== "all") {
      result = result.filter((book) => book.status === filter);
    }

    // Sort
    result.sort((a, b) => {
      switch (sort) {
        case "newest":
          return b.updatedAt - a.updatedAt;
        case "oldest":
          return a.updatedAt - b.updatedAt;
        case "title":
          return a.title.localeCompare(b.title);
        default:
          return 0;
      }
    });

    return result;
  }, [books, filter, sort]);

  const handleDuplicate = useCallback(async (bookId: Id<"books">) => {
    try {
      await duplicateBookMutation({ bookId });
    } catch (error) {
      console.error("Failed to duplicate book:", error);
    }
  }, [duplicateBookMutation]);

  const handleDelete = useCallback((bookId: Id<"books">) => {
    const book = books.find((b) => b._id === bookId);
    if (book) {
      setDeleteModal({ bookId, title: book.title });
    }
  }, [books]);

  const confirmDelete = useCallback(async () => {
    if (deleteModal) {
      setIsDeleting(true);
      try {
        await deleteBookMutation({ bookId: deleteModal.bookId });
        setDeleteModal(null);
      } catch (error) {
        console.error("Failed to delete book:", error);
      } finally {
        setIsDeleting(false);
      }
    }
  }, [deleteModal, deleteBookMutation]);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-display text-4xl text-gray-900 mb-2">My Books</h1>
          <p className="text-gray-600 text-lg">
            Your magical story collection ✨
          </p>
        </div>
      </div>

      {/* Stats */}
      {!isLoading && books.length > 0 && <StatsCards books={books} />}

      {/* Filter/Sort Bar */}
      {!isLoading && books.length > 0 && (
        <FilterSortBar
          filter={filter}
          sort={sort}
          onFilterChange={setFilter}
          onSortChange={setSort}
          bookCount={filteredAndSortedBooks.length}
        />
      )}

      {/* Content */}
      {isLoading ? (
        <LoadingSkeleton />
      ) : books.length === 0 ? (
        <EmptyState />
      ) : filteredAndSortedBooks.length === 0 ? (
        <div className="text-center py-16 px-4">
          <div className="w-20 h-20 mx-auto bg-gray-100 rounded-2xl flex items-center justify-center mb-4">
            <span className="text-4xl">🔍</span>
          </div>
          <p className="text-gray-600 text-lg mb-4">No books match this filter</p>
          <button
            onClick={() => setFilter("all")}
            className="text-primary-600 hover:text-primary-700 font-medium"
          >
            Show all books
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          <CreateBookCard />
          {filteredAndSortedBooks.map((book) => (
            <BookCard
              key={book._id}
              book={book}
              onDuplicate={handleDuplicate}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteModal && (
        <DeleteConfirmationModal
          bookTitle={deleteModal.title}
          onConfirm={confirmDelete}
          onCancel={() => setDeleteModal(null)}
          isDeleting={isDeleting}
        />
      )}
    </div>
  );
}
