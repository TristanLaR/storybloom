import { StoryDocument } from "@/components/storybook/document";
import { BookPrivacy } from "@/components/storybook/book-privacy";
export const metadata = { title: "Book privacy policy | StoryBloom" };
export default function PrivacyPage() {
  return (
    <StoryDocument title="Book privacy policy">
      <BookPrivacy headings />
      <section>
        <h2>Questions about your book?</h2>
        <p>
          Write to <a href="mailto:hello@storybloom.com">hello@storybloom.com</a>.
        </p>
      </section>
    </StoryDocument>
  );
}
