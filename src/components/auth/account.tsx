import Image from "next/image";
import Link from "next/link";
import { Heading } from "@/components/storybook/elements";
import { Sparkles } from "@/components/wizard/planner/icons";
import a from "./account.module.css";
import s from "@/components/storybook/story.module.css";

export function Account({ signup = false, children }: { signup?: boolean; children: React.ReactNode }) {
  return (
    <>
      <div aria-hidden="true" className={a.scene}>
        <div className={a.arch}>
          <Image
            alt=""
            unoptimized
            priority
            src={signup ? "/storybloom/signup-flight.webp" : "/storybloom/goodnight.webp"}
            width={signup ? 1182 : 621}
            height={signup ? 1330 : 621}
          />
        </div>
        <Image unoptimized alt="" src="/storybloom/poppies.webp" width={180} height={180} />
        <Image unoptimized alt="" src="/storybloom/daisies.webp" width={180} height={180} />
        <Sparkles />
      </div>
      <section className={a.form + " " + s.paper}>
        <Heading
          intro={
            signup
              ? "Keep your books and characters in one place."
              : "Sign in to pick up where you left off."
          }
        >
          {signup ? "Join StoryBloom" : "Welcome back"}
        </Heading>
        {children}
        <p className={a.switch}>
          {signup ? "Already have an account? " : "New to StoryBloom? "}
          <Link className={s.link} href={signup ? "/login" : "/signup"}>
            {signup ? "Sign in" : "Create an account"}
          </Link>
        </p>
      </section>
    </>
  );
}
