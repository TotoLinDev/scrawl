import type { ReactNode } from "react";
import styles from "./frame.module.css";
import { BackIcon, CameraIcon, PenIcon } from "./icons";

/** Each friend keeps their colour, on every phone. */
const GROUNDS = ["rose", "sky", "sun", "coral"];
export const groundOf = (turn: number) => `var(--${GROUNDS[turn % GROUNDS.length]})`;

type FrameProps = {
  ground: "sun" | "rose" | "sky" | "coral" | "white";
  /** Fills the screen down to the buttons. */
  picture: ReactNode;
  /** The picture takes the whole width on wide screens too. */
  isWide?: boolean;
  children: ReactNode;
  onBack?: () => void;
  /** These two stand where Back would. */
  onDraw?: () => void;
  onNewPhoto?: () => void;
};

/** One big picture with the buttons below it. */
export function Frame(props: FrameProps) {
  const { ground, picture, isWide = false, children, onBack, onDraw, onNewPhoto } = props;
  return (
    <main className={styles.frame} data-ground={ground} style={{ background: `var(--${ground})` }}>
      <div className={styles.space}>
        <div className={styles.picture} data-wide={isWide}>{picture}</div>
        <div className={styles.corner}>
          {onBack && (
            <button aria-label="Back" onClick={onBack}>
              <BackIcon />
            </button>
          )}
          {onDraw && (
            <button aria-label="Draw more" onClick={onDraw}>
              <PenIcon />
            </button>
          )}
          {onNewPhoto && (
            <button aria-label="New photo" onClick={onNewPhoto}>
              <CameraIcon />
            </button>
          )}
        </div>
      </div>
      <div className={styles.controls}>{children}</div>
    </main>
  );
}

export function Pair({ children }: { children: ReactNode }) {
  return <div className={styles.pair}>{children}</div>;
}

export function Mark({ children }: { children: ReactNode }) {
  return <p className={styles.mark}>{children}</p>;
}
