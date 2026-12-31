"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { drawingStore } from "@/lib/drawing";
import { finishTee, type Tee } from "@/lib/finish";
import { COLOURS, paint, Pen, PRINT, SIZES, type Ink } from "@/lib/pen";
import { Cloth } from "./cloth";
import { groundOf } from "./frame";
import { BackIcon, ClearIcon, EraserIcon, RedoIcon, UndoIcon } from "./icons";
import styles from "./studio.module.css";

type StudioProps = {
  onFinish: (tee: Tee) => void;
  onSend: () => void;
  /** Back to the ready-made designs. */
  onDesigns: () => void;
};

export function Studio({ onFinish, onSend, onDesigns }: StudioProps) {
  const { cut, before, strokes, canUndo, canRedo } = useSyncExternalStore(
    drawingStore.subscribe,
    drawingStore.get,
    drawingStore.getOnServer,
  );
  const [colour, setColour] = useState<Ink>(COLOURS[0].hex);
  const [width, setWidth] = useState<number>(SIZES[1].width);
  const [erasing, setErasing] = useState(false);
  const [drawingNow, setDrawingNow] = useState(false);

  const cloth = useRef<HTMLImageElement>(null);
  const ink = useRef<HTMLCanvasElement>(null);
  const pen = useRef<{ pointer: number; pen: Pen; toPrint: (e: PointerLike) => [number, number] }>(
    null,
  );
  const painted = useRef<unknown>(null);

  useEffect(() => {
    // A stroke that was just drawn is on the canvas already.
    if (painted.current === strokes) return;
    const context = ink.current?.getContext("2d");
    if (!context) return;
    paint(context, [...before.flat(), ...strokes]);
    painted.current = strokes;
  }, [before, strokes]);

  function start(event: PointerEvent<HTMLDivElement>) {
    const context = ink.current?.getContext("2d");
    // One finger draws. A second one, or the palm, is left out.
    if (pen.current || !context || event.button !== 0) return;
    const box = context.canvas.getBoundingClientRect();
    const scale = PRINT.width / box.width;
    const toPrint = (e: PointerLike): [number, number] => [
      Math.round((e.clientX - box.left) * scale),
      Math.round((e.clientY - box.top) * scale),
    ];
    event.currentTarget.setPointerCapture(event.pointerId);
    pen.current = {
      pointer: event.pointerId,
      pen: new Pen(context, erasing ? "eraser" : colour, width),
      toPrint,
    };
    pen.current.pen.moveTo(...toPrint(event));
    setDrawingNow(true);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (pen.current?.pointer !== event.pointerId) return;
    const steps = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const step of steps.length > 0 ? steps : [event]) {
      pen.current.pen.moveTo(...pen.current.toPrint(step));
    }
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    if (pen.current?.pointer !== event.pointerId) return;
    const { pen: done } = pen.current;
    pen.current = null;
    done.lift();
    drawingStore.addStroke(done.stroke);
    painted.current = drawingStore.get().strokes;
    setDrawingNow(false);
  }

  async function finish() {
    if (!cloth.current || !ink.current) return;
    onFinish(await finishTee(cloth.current, ink.current));
  }

  const isUntouched = strokes.length === 0 && !drawingNow;
  const isFriends = before.length > 0;
  const isBlank = isUntouched && !isFriends;
  const hasSteps = !isUntouched || canUndo || canRedo;

  return (
    <main
      className={styles.studio}
      data-friends={isFriends}
      style={
        {
          "--ink": colour,
          "--ground": isFriends ? groundOf(before.length) : "var(--sun)",
        } as CSSProperties
      }
    >
      <h1 className="hidden" tabIndex={-1}>
        {isFriends ? "Draw on your friend's tee" : "Draw on your tee"}
      </h1>
      <div className={styles.bar}>
        <span className={styles.start}>
          {!isFriends && (
            <button aria-label="Designs" onClick={onDesigns}>
              <BackIcon />
            </button>
          )}
          {hasSteps && (
            <button
              aria-label={isFriends ? "Clear what you drew" : "Clear the tee"}
              disabled={isUntouched}
              onClick={drawingStore.clear}
            >
              <ClearIcon />
            </button>
          )}
        </span>
        <p className={styles.name} data-big={!hasSteps}>
          {isFriends ? "Your turn" : "SCRAWL"}
        </p>
        {hasSteps && (
          <span className={styles.steps}>
            <button aria-label="Undo" disabled={!canUndo} onClick={drawingStore.undo}>
              <UndoIcon />
            </button>
            <button aria-label="Redo" disabled={!canRedo} onClick={drawingStore.redo}>
              <RedoIcon />
            </button>
          </span>
        )}
      </div>

      <div
        className={styles.stage}
        data-testid="stage"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <div className={styles.tee}>
          <Cloth
            cut={cut}
            alt={isFriends ? "Your friend's tee" : "Blank white tee"}
            cloth={cloth}
            ink={ink}
          />
          {isBlank && (
            <p className={styles.hint}>
              Draw <br />
              on me
            </p>
          )}
        </div>
      </div>

      <div className={styles.tools}>
        <fieldset className={styles.sizes}>
          <legend className="hidden">Pen size</legend>
          {SIZES.map((size) => (
            <label key={size.name}>
              <input
                className="hidden"
                type="radio"
                name="size"
                aria-label={size.name}
                checked={width === size.width}
                onChange={() => setWidth(size.width)}
              />
              <i style={{ "--dot": size.width } as CSSProperties} data-erasing={erasing} />
            </label>
          ))}
          <button aria-label="Eraser" aria-pressed={erasing} onClick={() => setErasing(!erasing)}>
            <EraserIcon />
          </button>
        </fieldset>
        <fieldset className={styles.colours}>
          <legend className="hidden">Colour</legend>
          {COLOURS.map(({ name, hex }) => (
            <label key={name}>
              <input
                className="hidden"
                type="radio"
                name="colour"
                aria-label={name}
                checked={!erasing && colour === hex}
                onChange={() => {
                  setColour(hex);
                  setErasing(false);
                }}
              />
              <i style={{ background: hex }} />
            </label>
          ))}
        </fieldset>
        {isBlank ? (
          <p className={styles.promise}>Draw it, wear it, pass it on</p>
        ) : (
          <div className={styles.finish}>
            <button className="second" onClick={onSend}>
              Pass it on
            </button>
            <button className="main" onClick={finish}>
              Put it on me
            </button>
          </div>
        )}
      </div>
    </main>
  );
}

type PointerLike = { clientX: number; clientY: number };
