/** The drawing is kept in these units, whatever the size of the screen. Same shape as the pictures of the tees. */
export const PRINT = { width: 1200, height: 1133 };

export const COLOURS = [
  { name: "Blue", hex: "#1c2fe0" },
  { name: "Pink", hex: "#ff6fba" },
  { name: "Red", hex: "#ff3d12" },
  { name: "Green", hex: "#0a9a55" },
  { name: "Orange", hex: "#ff9100" },
  { name: "Black", hex: "#111111" },
] as const;

export const SIZES = [
  { name: "Thin", width: 16 },
  { name: "Medium", width: 34 },
  { name: "Thick", width: 72 },
] as const;

export type Ink = (typeof COLOURS)[number]["hex"] | "eraser";

export type Stroke = {
  ink: Ink;
  width: number;
  /** x, y, x, y … in PRINT units. */
  points: number[];
};

/** Closer points only make the line shaky. */
const MIN_DISTANCE = 3;

/**
 * Draws one stroke as a row of overlapping dots whose size wavers a little, like a paint marker on
 * cloth. The same points always give the same line, so a saved drawing looks the way it was drawn.
 */
export class Pen {
  readonly stroke: Stroke;
  private middle: [number, number] = [0, 0];
  private untilNextDot = 0;
  private dots = 0;

  constructor(
    private readonly context: CanvasRenderingContext2D,
    ink: Ink,
    width: number,
  ) {
    this.stroke = { ink, width, points: [] };
  }

  moveTo(x: number, y: number) {
    const { points } = this.stroke;
    const length = points.length;
    if (length === 0) {
      points.push(x, y);
      this.middle = [x, y];
      this.fill(() => this.dot(x, y));
      return;
    }
    const lastX = points[length - 2];
    const lastY = points[length - 1];
    if (Math.hypot(x - lastX, y - lastY) < MIN_DISTANCE) return;
    points.push(x, y);

    const [fromX, fromY] = this.middle;
    const toX = (lastX + x) / 2;
    const toY = (lastY + y) / 2;
    this.fill(() => this.curve(fromX, fromY, lastX, lastY, toX, toY));
    this.middle = [toX, toY];
  }

  /** The line stops halfway to the last point until the pen is lifted. */
  lift() {
    const { points } = this.stroke;
    const x = points[points.length - 2];
    const y = points[points.length - 1];
    const [fromX, fromY] = this.middle;
    this.fill(() => this.curve(fromX, fromY, x, y, x, y));
  }

  private fill(addDots: () => void) {
    const { context, stroke } = this;
    context.globalCompositeOperation =
      stroke.ink === "eraser" ? "destination-out" : "source-over";
    context.fillStyle = stroke.ink === "eraser" ? "#000" : stroke.ink;
    context.beginPath();
    addDots();
    context.fill();
  }

  private curve(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number) {
    const length = Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.ceil(length);
    let x = x0;
    let y = y0;
    for (let step = 1; step <= steps; step++) {
      const t = step / steps;
      const a = (1 - t) * (1 - t);
      const b = 2 * (1 - t) * t;
      const c = t * t;
      const nextX = a * x0 + b * x1 + c * x2;
      const nextY = a * y0 + b * y1 + c * y2;
      this.untilNextDot -= Math.hypot(nextX - x, nextY - y);
      x = nextX;
      y = nextY;
      if (this.untilNextDot <= 0) this.dot(x, y);
    }
  }

  private dot(x: number, y: number) {
    const radius = this.stroke.width / 2;
    const n = this.dots++;
    const grain = Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;
    const size = radius * (0.93 + 0.05 * Math.sin(n * 0.7) + 0.07 * (grain - 0.5));
    this.context.moveTo(x + size, y);
    this.context.arc(x, y, size, 0, Math.PI * 2);
    this.untilNextDot += Math.max(1.5, radius * 0.24);
  }
}

type Strokes = readonly Stroke[];

export function paint(context: CanvasRenderingContext2D, strokes: Strokes) {
  context.clearRect(0, 0, PRINT.width, PRINT.height);
  for (const stroke of strokes) for (const draw of steps(context, stroke)) draw();
}

/** Units of line in a millisecond, unless that takes too long or is over in a blink. */
const PACE = 1.8;

/** Draws the turns again while you watch. Gives back a way to stop it. */
export function replay(
  context: CanvasRenderingContext2D,
  turns: readonly Strokes[],
  onTurnDone: (turn: number) => void,
) {
  context.clearRect(0, 0, PRINT.width, PRINT.height);
  const longest = 5000 / turns.length;
  let frame = 0;
  let turn = 0;
  let rest: (() => void)[] = [];
  let perMillisecond = 0;
  let last = 0;

  function next(now: number) {
    if (rest.length === 0) {
      if (last > 0) onTurnDone(turn++);
      if (turn === turns.length) return;
      rest = turns[turn].flatMap((stroke) => steps(context, stroke));
      const units = turns[turn].reduce((sum, { points }) => sum + length(points), 0);
      const time = Math.min(longest, Math.max(500, units / PACE));
      perMillisecond = rest.length / time;
    } else {
      const count = Math.max(1, Math.round((now - last) * perMillisecond));
      for (const draw of rest.splice(0, count)) draw();
    }
    last = now;
    frame = requestAnimationFrame(next);
  }
  frame = requestAnimationFrame(next);
  return () => cancelAnimationFrame(frame);
}

/** One stroke in its smallest pieces, to be drawn in this order. */
function steps(context: CanvasRenderingContext2D, { ink, width, points }: Stroke) {
  const pen = new Pen(context, ink, width);
  const draw: (() => void)[] = [];
  for (let i = 0; i < points.length; i += 2) draw.push(() => pen.moveTo(points[i], points[i + 1]));
  draw.push(() => pen.lift());
  return draw;
}

function length(points: readonly number[]) {
  let sum = 0;
  for (let i = 2; i < points.length; i += 2) {
    sum += Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1]);
  }
  return sum;
}
