import Image from "next/image";
import s from "@/components/storybook/story.module.css";

export function Garden() {
  return (
    <div aria-hidden="true" className={s.garden}>
      <Image
        unoptimized
        loading="eager"
        src="/storybloom/poppies.webp"
        alt=""
        width={368}
        height={368}
      />
      <Image
        unoptimized
        loading="eager"
        src="/storybloom/daisies.webp"
        alt=""
        width={368}
        height={368}
      />
      <svg viewBox="0 0 201 118" fill="none" className={s.plane}>
        <path
          d="M-5 100c42 1 91-39 70-49C38 37 27 115 105 77q28-13 56-46"
          stroke="#758996"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="5 8"
        />
        <image href="/storybloom/plane.webp" x="143" y="-8" width="62" height="62" />
      </svg>
    </div>
  );
}
