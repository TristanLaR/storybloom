import { CreateBookLink, Footer, Wordmark } from "@/components/storybook/elements";
import { Garden } from "@/components/wizard/planner/garden";
import s from "@/components/storybook/story.module.css";
import a from "@/components/auth/account.module.css";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={s.shell + " " + a.shell}>
      <Garden />
      <header className={s.header}>
        <Wordmark />
        <CreateBookLink />
      </header>
      <main className={a.account}>{children}</main>
      <Footer />
    </div>
  );
}
