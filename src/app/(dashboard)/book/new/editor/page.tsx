import { notFound } from "next/navigation";
import { SampleEditor } from "./sample-editor";

export const metadata = { title: "Story editor preview | StoryBloom" };

export default function EditorPreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <SampleEditor />;
}
