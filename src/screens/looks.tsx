import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { canSharePictures, keepPicture } from "@/lib/keep";
import { MARK, START, startOn, stickerPicture } from "@/lib/sticker";
import { Frame, Mark, Pair } from "./frame";
import { MinusIcon, PlusIcon } from "./icons";
import styles from "./looks.module.css";

/* The pictures here come from this browser or keep a hidden AI label, so next/image must not touch them. */
/* eslint-disable @next/next/no-img-element */

type PhotoScreenProps = {
  photo: string;
  /** Why this photo cannot be used, or null. */
  problem: string | null;
  onUse: () => void;
  onAgain: () => void;
  onBack: () => void;
};

export function PhotoScreen({ photo, problem, onUse, onAgain, onBack }: PhotoScreenProps) {
  return (
    <Frame
      ground="sun"
      onBack={onBack}
      picture={<img className={styles.photo} src={photo} alt="Your photo" />}
    >
      <h1 tabIndex={-1} className={problem ? styles.message : "hidden"}>
        {problem ?? "Your photo"}
      </h1>
      {problem ? (
        <button className="main" onClick={onAgain}>
          New photo
        </button>
      ) : (
        <Pair>
          <button className="second" onClick={onAgain}>
            Again
          </button>
          <button className="main" onClick={onUse}>
            Wear it
          </button>
        </Pair>
      )}
    </Frame>
  );
}

/** From here on, in seconds, there is a way out. */
const LONG = 60;

type WaitScreenProps = { photo: string; tee: string; onStop: () => void };

export function WaitScreen({ photo, tee, onStop }: WaitScreenProps) {
  const [isLong, setIsLong] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsLong(true), LONG * 1000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Frame
      ground="rose"
      picture={
        <>
          <img className={styles.photo} src={photo} alt="Your photo" />
          <img className={styles.swing} src={tee} alt="Your tee" />
        </>
      }
    >
      <h1 tabIndex={-1} className={styles.message}>
        Putting it on you
      </h1>
      <p role="status" className={styles.note}>
        {isLong ? "This one is taking longer." : "Usually under 30 seconds."}
      </p>
      {isLong && (
        <button className="second" onClick={onStop}>
          Stop waiting
        </button>
      )}
    </Frame>
  );
}

type KeepOrPassProps = { onKeep: () => Promise<void>; onSend: () => void };

function KeepOrPass({ onKeep, onSend }: KeepOrPassProps) {
  return (
    <Pair>
      <button className="second" onClick={() => void onKeep()}>
        {canSharePictures() ? "Share photo" : "Save photo"}
      </button>
      <button className="main" onClick={onSend}>
        Pass it on
      </button>
    </Pair>
  );
}

async function load(image: string) {
  const response = await fetch(image);
  if (!response.ok) throw new Error("No picture");
  return response.blob();
}

type ResultScreenProps = {
  image: string;
  onSend: () => void;
  onDraw: () => void;
  onAgain: () => void;
};

export function ResultScreen({ image, onSend, onDraw, onAgain }: ResultScreenProps) {
  // Fetched ahead, because a phone opens its list of apps only right after a tap.
  const picture = useRef<Promise<Blob>>(null);
  useEffect(() => {
    picture.current = load(image);
    picture.current.catch(() => {});
  }, [image]);

  return (
    <Frame
      ground="coral"
      onDraw={onDraw}
      onNewPhoto={onAgain}
      picture={
        <>
          <img
            className={styles.photo}
            src={image}
            alt="AI-generated picture of you wearing your tee"
          />
          <Mark>AI-generated</Mark>
        </>
      }
    >
      <h1 tabIndex={-1} className="hidden">
        You, wearing it
      </h1>
      <KeepOrPass
        onKeep={async () => keepPicture(await picture.current!.catch(() => load(image)), "scrawl-ai-generated")}
        onSend={onSend}
      />
    </Frame>
  );
}

type Point = { x: number; y: number };

const STEP = 0.02;
const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -STEP, y: 0 },
  ArrowRight: { x: STEP, y: 0 },
  ArrowUp: { x: 0, y: -STEP },
  ArrowDown: { x: 0, y: STEP },
};
const between = (low: number, value: number, high: number) => Math.min(high, Math.max(low, value));

type StickerScreenProps = {
  photo: string;
  tee: string;
  /** Why a try-on that was asked for did not come, or null. */
  reason: string | null;
  onSend: () => void;
  onDraw: () => void;
  onAgain: () => void;
};

/** Without the try-on service: the tee lies on the photo, and fingers put it in place. */
export function StickerScreen(props: StickerScreenProps) {
  const { photo, tee, reason, onSend, onDraw, onAgain } = props;
  const [place, setPlace] = useState(START);
  const [isPlaced, setIsPlaced] = useState(false);
  const fingers = useRef(new Map<number, Point>());
  const photoImage = useRef<HTMLImageElement>(null);
  const teeImage = useRef<HTMLImageElement>(null);

  /** `by` moves in parts of the picture. The tee's middle never leaves it. */
  function change(by: Point, grow = 1, turn = 0) {
    setPlace((now) => ({
      x: between(0, now.x + by.x, 1),
      y: between(0, now.y + by.y, 1),
      size: between(0.3, now.size * grow, 2.5),
      turn: now.turn + turn,
    }));
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const last = fingers.current.get(event.pointerId);
    if (!last) return;
    const next = { x: event.clientX, y: event.clientY };
    const box = event.currentTarget.parentElement!.getBoundingClientRect();
    const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1];
    fingers.current.set(event.pointerId, next);
    // Two fingers each move the tee half of the way.
    const share = other ? 0.5 : 1;
    const by = {
      x: ((next.x - last.x) / box.width) * share,
      y: ((next.y - last.y) / box.height) * share,
    };
    if (!other) return change(by);
    const [before, after] = [last, next].map(({ x, y }) => ({
      length: Math.max(1, Math.hypot(x - other.x, y - other.y)),
      angle: Math.atan2(y - other.y, x - other.x),
    }));
    const turn = ((((after.angle - before.angle) * 180) / Math.PI + 540) % 360) - 180;
    change(by, after.length / before.length, turn);
  }

  const lift = (event: PointerEvent) => void fingers.current.delete(event.pointerId);

  function key(event: KeyboardEvent) {
    const by = ARROWS[event.key];
    if (!by) return;
    event.preventDefault();
    change(by);
  }

  return (
    <Frame
      ground="sky"
      onDraw={onDraw}
      onNewPhoto={onAgain}
      picture={
        <>
          <img
            ref={photoImage}
            className={styles.photo}
            src={photo}
            alt="Your photo"
            draggable={false}
            onLoad={({ currentTarget }) => {
              if (isPlaced) return;
              setPlace(startOn(currentTarget));
              setIsPlaced(true);
            }}
          />
          <button
            className={styles.sticker}
            aria-label="Your tee. Drag it, or use the arrow keys."
            style={{
              left: `${place.x * 100}%`,
              top: `${place.y * 100}%`,
              width: `${place.size * 100}%`,
              rotate: `${place.turn}deg`,
              visibility: isPlaced ? "visible" : "hidden",
            }}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
            }}
            onPointerMove={move}
            onPointerUp={lift}
            onPointerCancel={lift}
            onKeyDown={key}
          >
            <img ref={teeImage} src={tee} alt="" draggable={false} />
          </button>
          <div className={styles.sizes}>
            <button aria-label="Smaller" onClick={() => change({ x: 0, y: 0 }, 1 / 1.1)}>
              <MinusIcon />
            </button>
            <button aria-label="Bigger" onClick={() => change({ x: 0, y: 0 }, 1.1)}>
              <PlusIcon />
            </button>
          </div>
          <Mark>{MARK}</Mark>
        </>
      }
    >
      <h1 tabIndex={-1} className={styles.message}>
        Drag it into place
      </h1>
      {reason && <p className={styles.note}>{reason}</p>}
      <KeepOrPass
        onKeep={async () =>
          keepPicture(
            await stickerPicture(photoImage.current!, teeImage.current!, place),
            "scrawl-sticker",
          )
        }
        onSend={onSend}
      />
    </Frame>
  );
}
