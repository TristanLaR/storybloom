import Link from "next/link";
import { Wordmark, Footer, Heading } from "./elements";
import { Garden } from "@/components/wizard/planner/garden";
import s from "./story.module.css";
import d from "./document.module.css";

export function StoryDocument({
  title,
  children,
  date,
}: {
  title: string;
  children: React.ReactNode;
  date?: string;
}) {
  return (
    <div className={s.shell} id="top">
      <Garden />
      <header className={s.header}>
        <Wordmark />
        <Link className={s.link} href="/">
          Back home
        </Link>
      </header>
      <main className={d.document}>
        <Heading intro={date}>{title}</Heading>
        <article className={s.paper}>{children}</article>
        <a className={s.link} href="#top">
          Back to top
        </a>
      </main>
      <Footer />
    </div>
  );
}
