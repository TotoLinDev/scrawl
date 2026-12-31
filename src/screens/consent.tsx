import { useRef, useState } from "react";
import { BackIcon } from "./icons";
import styles from "./consent.module.css";

const QUESTIONS = [
  { id: "adult", label: "I am 18 or older, and the photo is of me" },
  { id: "agreed", label: "I agree to this use of my photo" },
];

/** What it says about Clothsy comes from section 5 of its terms, read on 30 December 2026. */
export function ConsentScreen({ onBack, onAgree }: { onBack: () => void; onAgree: () => void }) {
  const [missing, setMissing] = useState<string[]>([]);
  const form = useRef<HTMLFormElement>(null);

  function check() {
    const open = QUESTIONS.map(({ id }) => id).filter((id) => !new FormData(form.current!).has(id));
    if (open.length === 0) return onAgree();
    setMissing(open);
    form.current!.querySelector<HTMLInputElement>(`[name=${open[0]}]`)?.focus();
  }

  return (
    <main className={styles.sheet}>
      <button className={styles.back} aria-label="Back" onClick={onBack}>
        <BackIcon />
      </button>
      <h1 tabIndex={-1}>
        Before your <br />
        photo
      </h1>
      <dl className={styles.terms}>
        <dt>90 days</dt>
        <dd>
          <a href="https://clothsyai.fabricvton.com/tos" target="_blank" rel="noreferrer">
            Clothsy
          </a>{" "}
          gets your photo and your tee to make the picture. It keeps all three and may train its AI
          with them.
        </dd>
        <dt>Never</dt>
        <dd>SCRAWL does not keep your photo.</dd>
      </dl>
      <form
        ref={form}
        className={styles.questions}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          check();
        }}
      >
        {QUESTIONS.map(({ id, label }) => (
          <label key={id}>
            <input
              type="checkbox"
              name={id}
              aria-invalid={missing.includes(id)}
              aria-describedby={missing.includes(id) ? "missing" : undefined}
              onChange={() => setMissing(missing.filter((other) => other !== id))}
            />
            {label}
          </label>
        ))}
        {missing.length > 0 && (
          <p id="missing" className={styles.missing}>
            Tick both to go on.
          </p>
        )}
        <button className="main">Take my photo</button>
      </form>
    </main>
  );
}
