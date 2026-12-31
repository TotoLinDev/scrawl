import { CUTS, type Cut } from "./cut";
import { packTee, packTurn, unpackTee, unpackTurn } from "./pack";
import { COLOURS, type Stroke } from "./pen";

type Strokes = readonly Stroke[];

/** One version of the tee. */
type Version = { cut: Cut; strokes: Strokes };

type Drawing = Version & {
  /** What friends drew before, one after the other. Empty on a tee of your own. */
  before: readonly Strokes[];
  canUndo: boolean;
  canRedo: boolean;
};

const KEY = "scrawl:drawing:1";
/** What was drawn on a friend's tee is kept apart, so opening a link never costs you your own tee. */
const TURN_KEY = "scrawl:turn:1";
const BLANK_TEE: Version = { cut: CUTS[0], strokes: [] };
const BLANK: Drawing = { ...BLANK_TEE, before: [], canUndo: false, canRedo: false };

/** The friend's tee that is being drawn on, as it came in the link. */
type Received = {
  packed: string;
  cut: Cut;
  turns: readonly string[];
  before: readonly Strokes[];
};
let received: Received | null = null;
/** Every version of the drawing, so clearing the tee can be undone like a stroke. */
let versions: Version[] = [];
let current = 0;
let drawing = BLANK;
const listeners = new Set<() => void>();

function isStroke(value: unknown): value is Stroke {
  if (typeof value !== "object" || value === null) return false;
  const { ink, width, points } = value as Record<string, unknown>;
  return (
    (ink === "eraser" || COLOURS.some(({ hex }) => hex === ink)) &&
    Number.isFinite(width) &&
    Array.isArray(points) &&
    points.length >= 2 &&
    points.length % 2 === 0 &&
    points.every(Number.isFinite)
  );
}

const isStrokes = (value: unknown): value is Strokes =>
  Array.isArray(value) && value.every(isStroke);

function load(): Version {
  try {
    if (!received) {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
      // Before there were two cuts, only the strokes were kept.
      if (isStrokes(saved)) return { cut: "men", strokes: saved };
      return CUTS.includes(saved?.cut) && isStrokes(saved.strokes) ? saved : BLANK_TEE;
    }
    const { cut, packed } = received;
    const saved = JSON.parse(localStorage.getItem(TURN_KEY) ?? "{}");
    return { cut, strokes: saved.tee === packed && isStrokes(saved.strokes) ? saved.strokes : [] };
  } catch {
    return { cut: received?.cut ?? BLANK_TEE.cut, strokes: [] };
  }
}

function save() {
  try {
    const { cut, strokes } = drawing;
    if (received) {
      localStorage.setItem(TURN_KEY, JSON.stringify({ tee: received.packed, strokes }));
    } else {
      localStorage.setItem(KEY, JSON.stringify({ cut, strokes }));
    }
  } catch {
    // Storage is full or turned off: the drawing still works, it is only not kept.
  }
}

function show(version: number) {
  current = version;
  drawing = {
    before: received?.before ?? BLANK.before,
    ...versions[version],
    canUndo: version > 0,
    canRedo: version < versions.length - 1,
  };
}

function change(version: number) {
  show(version);
  save();
  listeners.forEach((listener) => listener());
}

function add(version: Version) {
  versions = [...versions.slice(0, current + 1), version];
  change(versions.length - 1);
}

function start() {
  versions = [load()];
  show(0);
  listeners.forEach((listener) => listener());
}

export const drawingStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  get() {
    if (versions.length === 0) {
      versions = [load()];
      show(0);
    }
    return drawing;
  },
  getOnServer: () => BLANK,
  addStroke: (stroke: Stroke) =>
    add({ cut: drawing.cut, strokes: [...drawing.strokes, stroke] }),
  clear: () => add({ cut: drawing.cut, strokes: [] }),
  /** Takes another tee, blank or with a design. What was drawn before is one Undo away. */
  take(cut: Cut, strokes: Strokes) {
    if (drawingStore.get().strokes.length > 0) return add({ cut, strokes });
    versions = [{ cut, strokes }];
    change(0);
  },
  undo: () => drawing.canUndo && change(current - 1),
  redo: () => drawing.canRedo && change(current + 1),

  /** Goes on with the tee from a link. False when the link is damaged. */
  receive(packed: string) {
    const tee = unpackTee(packed);
    if (!tee) return false;
    const { cut, turns } = tee;
    received = { packed, cut, turns, before: turns.map((turn) => unpackTurn(turn)!) };
    start();
    return true;
  },
  /** Back to your own tee. */
  leave() {
    received = null;
    start();
  },
  turns() {
    const { before, strokes } = drawingStore.get();
    return strokes.length > 0 ? [...before, strokes] : before;
  },
  /** The whole tee as text for a link. Turns of friends go on just as they came. */
  pack() {
    const { cut, strokes } = drawingStore.get();
    const mine = strokes.length > 0 ? [packTurn(strokes)] : [];
    return packTee(cut, [...(received?.turns ?? []), ...mine]);
  },
};
