import { Wordmark, PageState, Footer, BookLink } from "@/components/storybook/elements";
import { Garden } from "@/components/wizard/planner/garden";
import s from "@/components/storybook/story.module.css";

export default function NotFound() {
  return (
    <div className={s.shell}>
      <Garden />
      <header className={s.header}>
        <Wordmark />
      </header>
      <main className={s.main}>
        <PageState title="We lost the page" art="plane">
          <p>This link doesn’t lead to a page we can find. Let’s fly back home.</p>
          <BookLink href="/">Back to StoryBloom</BookLink>
        </PageState>
      </main>
      <Footer />
    </div>
  );
}
