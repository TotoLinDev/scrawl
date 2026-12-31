import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { CUTS, type Cut } from "@/lib/cut";
import { DESIGNS } from "@/lib/designs";
import { drawingStore } from "@/lib/drawing";
import { unpackTurn } from "@/lib/pack";
import { paint } from "@/lib/pen";
import { Cloth } from "./cloth";
import { groundOf } from "./frame";
import styles from "./designs.module.css";

const NAMES: Record<Cut, string> = { women: "Women", men: "Men" };
/** The size of the pictures here, compared with the drawing. */
const SMALL = 0.5;

/** The first screen: ready-made tees to put on, to draw on, or to pass over for a blank one. */
export function DesignsScreen({ onDraw }: { onDraw: () => void }) {
  const mine = useSyncExternalStore(
    drawingStore.subscribe,
    drawingStore.get,
    drawingStore.getOnServer,
  );
  const [chosen, setChosen] = useState<Cut | null>(null);
  const cut = chosen ?? mine.cut;
  const isStarted = mine.strokes.length > 0;

  return (
    <main className={styles.designs}>
      <h1 className={styles.name} tabIndex={-1}>
        SCRAWL
      </h1>
      <fieldset className={styles.cuts}>
        <legend className="hidden">Cut</legend>
        {CUTS.map((one) => (
          <label key={one}>
            <input
              className="hidden"
              type="radio"
              name="cut"
              checked={cut === one}
              onChange={() => setChosen(one)}
            />
            {NAMES[one]}
          </label>
        ))}
      </fieldset>
      <p className={styles.promise}>Draw it, wear it, pass it on</p>
      <ul className={styles.rack}>
        {DESIGNS.filter((design) => design.cut === cut).map((design, i) => (
          <li key={design.name} style={{ "--ground": groundOf(i) } as CSSProperties}>
            <Design {...design} onDraw={onDraw} />
          </li>
        ))}
      </ul>
      <div className={styles.own}>
        <button
          className="main"
          onClick={() => {
            if (!isStarted) drawingStore.take(cut, []);
            onDraw();
          }}
        >
          {isStarted ? "Keep drawing" : "Draw my own"}
        </button>
      </div>
    </main>
  );
}

type DesignProps = (typeof DESIGNS)[number] & { onDraw: () => void };

function Design({ cut, name, packed, onDraw }: DesignProps) {
  const strokes = useMemo(() => unpackTurn(packed)!, [packed]);
  const ink = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = ink.current?.getContext("2d");
    if (!context) return;
    context.setTransform(SMALL, 0, 0, SMALL, 0, 0);
    paint(context, strokes);
  }, [strokes]);

  return (
    <button
      onClick={() => {
        drawingStore.take(cut, strokes);
        onDraw();
      }}
    >
      <span className={styles.tee}>
        <Cloth cut={cut} alt={name} scale={SMALL} ink={ink} />
      </span>
    </button>
  );
}
