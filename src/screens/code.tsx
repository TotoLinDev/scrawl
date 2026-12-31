import { useRef, useState } from "react";
import { enterCode } from "@/lib/live";
import { BackIcon } from "./icons";
import styles from "./consent.module.css";

type CodeScreenProps = {
  tee: string;
  onBack: () => void;
  onOpen: () => void;
  /** Goes on without a try-on. */
  onSticker: () => void;
};

export function CodeScreen({ tee, onBack, onOpen, onSticker }: CodeScreenProps) {
  const [problem, setProblem] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function check() {
    if (isChecking || !input.current) return;
    setIsChecking(true);
    const found = await enterCode(input.current.value);
    setIsChecking(false);
    // Whoever went back in the meantime stays there.
    if (!input.current) return;
    if (!found) return onOpen();
    setProblem(found);
    input.current.focus();
  }

  return (
    <main className={styles.sheet}>
      <button className={styles.back} aria-label="Back" onClick={onBack}>
        <BackIcon />
      </button>
      <h1 tabIndex={-1}>
        Got the <br />
        code?
      </h1>
      <div className={styles.tee}>
        {/* A picture made in the browser has nothing for next/image to improve. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={tee} alt="Your tee" />
      </div>
      <form
        className={styles.questions}
        onSubmit={(event) => {
          event.preventDefault();
          void check();
        }}
      >
        <input
          ref={input}
          className={styles.code}
          aria-label="Access code"
          aria-invalid={problem !== null}
          aria-describedby={problem ? "code-problem" : undefined}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
        />
        {problem && (
          <p id="code-problem" className={styles.missing} role="alert">
            {problem}
          </p>
        )}
        <button className="main">Let me in</button>
        <button type="button" className={styles.without} onClick={onSticker}>
          No code? Use a sticker
        </button>
      </form>
    </main>
  );
}
