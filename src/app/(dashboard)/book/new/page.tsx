import type { Metadata } from "next";
import { fraunces } from "@/components/home/fonts";
import { BookPlanner } from "@/components/wizard/planner/book-planner";

export const metadata: Metadata = {
  title: "Create a book | StoryBloom",
  icons: { icon: "/storybloom/bloom.svg" },
};

export default function NewBookPage() {
  return (
    <div className={fraunces.variable}>
      <BookPlanner />
    </div>
  );
}
