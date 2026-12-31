import { useEffect, useRef, useState, type CSSProperties, type Ref, type RefObject } from "react";
import type { Cut } from "@/lib/cut";
import { finishTee, type Tee } from "@/lib/finish";
import { paint, replay, type Stroke } from "@/lib/pen";
import { Cloth } from "./cloth";
import { Frame, groundOf, Pair } from "./frame";
import styles from "./relay.module.css";

/** What each friend drew, one after the other. */
export type Turns = readonly (readonly Stroke[])[];

/** More would be too small to see. */
const SMALL_ONES = 4;
/** Their size, compared with the drawing. */
const SMALL = 0.3;
const NUMBERS = ["Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

const ground = (turn: number) => ({ "--ground": groundOf(turn) }) as CSSProperties;

type SmallProps = { cut: Cut; turns: Turns; turn: number; isShown: boolean };

/** The tee as it was after one turn. */
function Small({ cut, turns, turn, isShown }: SmallProps) {
  const ink = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = ink.current?.getContext("2d");
    if (!context) return;
    context.setTransform(SMALL, 0, 0, SMALL, 0, 0);
    paint(context, turns.slice(0, turn + 1).flat());
  }, [turns, turn]);
  return (
    <li style={ground(turn)} data-shown={isShown}>
      <div className={styles.tee}>
        <Cloth cut={cut} alt={`After friend ${turn + 1}`} scale={SMALL} ink={ink} />
      </div>
    </li>
  );
}

type ChainProps = {
  cut: Cut;
  turns: Turns;
  isReplayed?: boolean;
  cloth?: Ref<HTMLImageElement>;
  ink: RefObject<HTMLCanvasElement | null>;
};

/** The tee as it is now, and below it how it got there. */
function Chain({ cut, turns, isReplayed = false, cloth, ink }: ChainProps) {
  const [done, setDone] = useState(isReplayed ? 0 : turns.length);

  useEffect(() => {
    const context = ink.current?.getContext("2d");
    if (!context) return;
    if (isReplayed && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return replay(context, turns, (turn) => setDone(turn + 1));
    }
    paint(context, turns.flat());
  }, [turns, isReplayed, ink]);

  const now = turns.length - 1;
  const first = Math.max(0, now - SMALL_ONES);
  return (
    <div className={styles.chain}>
      <div className={styles.now} style={ground(now)}>
        <div className={styles.tee}>
          <Cloth cut={cut} alt="The tee now" cloth={cloth} ink={ink} />
        </div>
      </div>
      {now > 0 && (
        <ol className={styles.before}>
          {turns.slice(first, now).map((_, i) => (
            <Small key={first + i} cut={cut} turns={turns} turn={first + i} isShown={done > first + i} />
          ))}
        </ol>
      )}
    </div>
  );
}

type ReceivedScreenProps = {
  cut: Cut;
  turns: Turns;
  onDraw: () => void;
  onWear: (tee: Tee) => void;
  onBlank: () => void;
};

/** A tee from a friend. It draws itself again, one friend after the other. */
export function ReceivedScreen({ cut, turns, onDraw, onWear, onBlank }: ReceivedScreenProps) {
  const cloth = useRef<HTMLImageElement>(null);
  const ink = useRef<HTMLCanvasElement>(null);

  async function wear() {
    const context = ink.current?.getContext("2d");
    if (!cloth.current || !context) return;
    // It may still be drawing itself.
    paint(context, turns.flat());
    onWear(await finishTee(cloth.current, context.canvas));
  }

  return (
    <Frame
      ground="white"
      isWide
      picture={<Chain cut={cut} turns={turns} isReplayed cloth={cloth} ink={ink} />}
    >
      <h1 tabIndex={-1} className={styles.title}>
        {turns.length === 1
          ? "Your friend drew this"
          : `${NUMBERS[turns.length - 2] ?? turns.length} friends, one tee`}
      </h1>
      <Pair>
        <button className="second" onClick={wear}>
          Wear it
        </button>
        <button className="main" onClick={onDraw}>
          Draw on it
        </button>
      </Pair>
      <button className={styles.blank} onClick={onBlank}>
        Start with a blank tee
      </button>
    </Frame>
  );
}

export function DamagedScreen({ onBlank }: { onBlank: () => void }) {
  return (
    <Frame ground="rose" picture={null}>
      <h1 tabIndex={-1} className={styles.title}>
        This link got cut short
      </h1>
      <p className={styles.note}>Ask your friend to send the tee again.</p>
      <button className="main" onClick={onBlank}>
        Start with a blank tee
      </button>
    </Frame>
  );
}

type SendScreenProps = {
  cut: Cut;
  turns: Turns;
  link: string;
  /** There is a photo in play, so say that it stays here. */
  hasPhoto: boolean;
  onBack: () => void;
};

export function SendScreen({ cut, turns, link, hasPhoto, onBack }: SendScreenProps) {
  const ink = useRef<HTMLCanvasElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"ready" | "copied" | "by-hand">("ready");
  const canShare = "share" in navigator;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setState("copied");
    } catch {
      setState("by-hand");
    }
  }

  async function send() {
    try {
      await navigator.share({ text: "Your turn. Draw on my tee.", url: link });
    } catch (error) {
      // Closing the list of apps is no failure.
      if (!(error instanceof DOMException && error.name === "AbortError")) await copy();
    }
  }

  useEffect(() => {
    if (state === "by-hand") field.current?.select();
    if (state !== "copied") return;
    const timer = setTimeout(() => setState("ready"), 3000);
    return () => clearTimeout(timer);
  }, [state]);

  const copyButton = (className: string) => (
    <button className={className} onClick={copy}>
      {state === "copied" ? "Copied" : "Copy link"}
    </button>
  );

  return (
    <Frame
      ground="white"
      isWide
      onBack={onBack}
      picture={<Chain cut={cut} turns={turns} ink={ink} />}
    >
      <h1 tabIndex={-1} className={styles.title}>
        Pass it on
      </h1>
      <p className={styles.note}>
        {hasPhoto ? "Only the tee goes, not your photo." : "Your friend draws on top."}
      </p>
      {state === "by-hand" && (
        <input ref={field} className={styles.link} readOnly aria-label="Copy this link" value={link} />
      )}
      {canShare ? (
        <Pair>
          {copyButton("second")}
          <button className="main" onClick={send}>
            Send
          </button>
        </Pair>
      ) : (
        copyButton("main")
      )}
      <p role="status" className="hidden">
        {state === "copied" && "Link copied"}
        {state === "by-hand" && "Copy the link from the box"}
      </p>
    </Frame>
  );
}
