import s from "./story-progress.module.css";

function LittleBook({ reviewing }: { reviewing: boolean }) {
  return (
    <svg viewBox="0 0 224 138" className={s.book} aria-hidden="true" fill="none">
      <ellipse cx="112" cy="117" rx="93" ry="7" fill="#9b643b" opacity=".12" />
      <g stroke="#172e49" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
        <path
          fill="#ed4931"
          d="M27 45Q69 29 112 48Q156 29 197 45L208 110Q163 100 123 116Q113 125 101 116Q61 101 16 110Z"
        />
        <path
          fill="#ffd690"
          d="M30 38Q75 26 112 45Q153 26 194 38L203 105Q157 94 112 114Q67 94 21 105Z"
        />
        <path
          fill="#fffdf3"
          d="M33 33Q73 22 112 42Q151 22 191 33L200 100Q158 88 112 110Q66 88 24 100Z"
        />
        <path d="M112 43V109" stroke="#d6b483" />
        <path d="M105 43Q74 27 37 36M119 43Q150 27 187 36" stroke="#f6e1b7" />
        <path
          fill="#e64028"
          stroke="#ae311f"
          strokeWidth="1.2"
          d="M68 99L79 101L75 129L70 122L63 127Z"
        />
      </g>
      <path fill="#bde7ef" d="M42 44Q73 37 100 51V91Q69 78 36 86Z" />
      <circle cx="60" cy="58" r="10" fill="#ffb72c" />
      <path fill="#4bada2" d="M38 71Q54 58 67 71L85 85Q60 80 36 86Z" />
      <path fill="#1d8071" d="M100 61Q84 51 57 83Q78 82 100 91Z" />
      <path d="M89 66Q76 70 81 75T70 84" stroke="#ffdb87" strokeWidth="3" />
      <path
        d="M127 48Q151 39 181 42M127 55Q143 50 163 50"
        stroke="#eb9377"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <g
        stroke="#304f69"
        strokeWidth="3"
        strokeLinecap="round"
        className={reviewing ? undefined : s.writing}
      >
        <path d="M128 66L182 62" />
        <path d="M128 77L183 73" />
        <path d="M128 88L166 85" />
      </g>
      {reviewing ? (
        <g className={s.lens} stroke="#182f4f" strokeWidth="2.3" strokeLinecap="round">
          <path d="M170 80L194 104" strokeWidth="10" />
          <path d="M170 80L194 104" stroke="#ed5537" strokeWidth="5.5" />
          <circle cx="155" cy="65" r="22" fill="#ffbf3c" />
          <circle cx="155" cy="65" r="17" fill="#e2f5fb" />
          <path d="M142 66L166 64M148 75L161 74" stroke="#3d6682" strokeWidth="3.5" />
          <path d="M143 60Q146 54 153 53" stroke="white" strokeWidth="4" />
        </g>
      ) : (
        <g className={s.pencil} stroke="#293756" strokeWidth="1.5" strokeLinejoin="round">
          <g transform="translate(128 66) rotate(36)">
            <path d="M0 0L-5 -14V-56H5V-14Z" fill="#ffddaf" />
            <path d="M-5 -14V-56H5V-14Q2 -17 0 -14Q-2 -17 -5 -14Z" fill="#ffb52a" />
            <path d="M-2 -17V-50" stroke="#fff2af" strokeWidth="2" />
            <path d="M0 0L-2 -5H2Z" fill="#233e58" />
            <rect x="-5" y="-62" width="10" height="10" rx="3" fill="#ff7763" />
            <path d="M-5 -55H5V-50H-5Z" fill="#92d6d4" />
          </g>
        </g>
      )}
      <g fill="#ffac19">
        <path className={s.star} d="M23 14Q24 25 34 26Q24 28 23 39Q21 28 12 26Q21 25 23 14Z" />
        <path className={s.star} d="M42 7Q42 14 49 15Q42 16 42 23Q41 16 34 15Q41 14 42 7Z" />
        <path
          className={s.star}
          d="M209 49Q210 58 218 59Q210 60 209 69Q208 60 200 59Q208 58 209 49Z"
        />
      </g>
    </svg>
  );
}

export function StoryProgress({ reviewing }: { reviewing: boolean }) {
  return (
    <div className={s.progress} role="status" aria-atomic="true">
      <LittleBook reviewing={reviewing} />
      <div className={s.steps} aria-hidden="true">
        <span data-done={reviewing}>{reviewing ? "✓" : "1"}</span> Write
        <i />
        <span data-pending={!reviewing}>2</span> Review
      </div>
      <strong key={String(reviewing)}>
        {reviewing ? "Reading it back" : "Writing your story"}
      </strong>
      <div className={s.caption}>
        {reviewing
          ? "Checking how each page leads to the next and how the pictures fit the words."
          : "Choosing an idea from your details and writing all 11 scenes. This can take a few minutes."}
      </div>
    </div>
  );
}
