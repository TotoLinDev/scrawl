import type { Cut } from "./cut";
import { COLOURS, PRINT, SIZES, type Ink, type Stroke } from "./pen";

/**
 * Turns a tee into text short enough to travel inside a link, and back.
 *
 * A tee is a row of turns, one for each friend who drew on it. A turn is packed once, by the friend
 * who drew it, and then handed on as it is, so a drawing never gets rougher on its way.
 */

/** 32 letters that end a number and 32 that say it goes on. All of them are safe in a link. */
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
/** Links that are out there count on this order: new colours go at the end. */
const INKS: Ink[] = ["eraser", ...COLOURS.map(({ hex }) => hex)];
const WIDTHS: number[] = SIZES.map(({ width }) => width);

/** Points sit on a grid this wide, in PRINT units. On a phone that is less than a pixel. */
const GRID = 2;
/** How far, in PRINT units, the packed line may run beside the one that was drawn. */
const TOLERANCE = 3;
/** A finger that slides off the tee is still followed, but not further than this. */
const OUTSIDE = 2000;
const MAX_TURNS = 50;
const MAX_LENGTH = 100_000;

/** Stands before the turns on a women's tee. Links without it are older, or for the men's. No turn is this short. */
const WOMEN = "w";

type Point = readonly [number, number];

export function packTurn(strokes: readonly Stroke[]): string {
  return strokes.map(packStroke).join("");
}

function packStroke({ ink, width, points }: Stroke): string {
  const kept = thin(points);
  let packed = LETTERS[INKS.indexOf(ink) * WIDTHS.length + WIDTHS.indexOf(width)];
  packed += number(kept.length);
  let [lastX, lastY] = [0, 0];
  for (const [x, y] of kept) {
    packed += signed(x - lastX) + signed(y - lastY);
    [lastX, lastY] = [x, y];
  }
  return packed;
}

/** Null when the text is damaged. */
export function unpackTurn(packed: string): Stroke[] | null {
  let at = 0;
  const next = () => {
    let value = 0;
    for (let shift = 0; shift < 30; shift += 5) {
      const digit = LETTERS.indexOf(packed[at++] ?? "?");
      if (digit < 0) return NaN;
      value += (digit & 31) << shift;
      if (digit < 32) return value;
    }
    return NaN;
  };
  const nextSigned = () => {
    const value = next();
    return value & 1 ? -(value + 1) / 2 : value / 2;
  };

  const strokes: Stroke[] = [];
  while (at < packed.length) {
    const kind = LETTERS.indexOf(packed[at++]);
    const ink = INKS[Math.floor(kind / WIDTHS.length)];
    const width = WIDTHS[kind % WIDTHS.length];
    const count = next();
    // Every point takes two letters or more.
    if (!ink || !width || !(count >= 1 && count * 2 <= packed.length - at)) return null;
    const points: number[] = [];
    let [x, y] = [0, 0];
    for (let i = 0; i < count; i++) {
      x += nextSigned();
      y += nextSigned();
      if (!(Math.abs(x) <= OUTSIDE && Math.abs(y) <= OUTSIDE)) return null;
      points.push(x * GRID, y * GRID);
    }
    strokes.push({ ink, width, points });
  }
  return strokes.length > 0 ? strokes : null;
}

/** All turns, with a sum at the end that shows when a chat app has cut the link short. */
export function packTee(cut: Cut, turns: readonly string[]): string {
  const body = [...(cut === "women" ? [WOMEN] : []), ...turns].join(".");
  return `${body}.${sum(body)}`;
}

/** Null when the text is damaged. */
export function unpackTee(packed: string): { cut: Cut; turns: string[] } | null {
  if (packed.length > MAX_LENGTH) return null;
  const end = packed.lastIndexOf(".");
  const body = packed.slice(0, end);
  if (end < 1 || packed.slice(end + 1) !== sum(body)) return null;
  const turns = body.split(".");
  const cut = turns[0] === WOMEN ? "women" : "men";
  if (cut === "women") turns.shift();
  const isWhole = turns.length > 0 && turns.length <= MAX_TURNS && turns.every((turn) => unpackTurn(turn));
  return isWhole ? { cut, turns } : null;
}

function sum(text: string): string {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = (Math.imul(hash, 33) ^ text.charCodeAt(i)) >>> 0;
  // Digits and small letters only: chat apps like to leave a last "-" or "_" out of a link.
  return hash.toString(36);
}

/** Five bits a letter, the smallest first. */
function number(value: number): string {
  let packed = "";
  let rest = value;
  while (rest > 31) {
    packed += LETTERS[32 + (rest & 31)];
    rest >>= 5;
  }
  return packed + LETTERS[rest];
}

const signed = (value: number) => number(value < 0 ? -value * 2 - 1 : value * 2);

/**
 * The fewest points that still give the same line, on the grid. The pen turns points into curves, so
 * this compares with those curves: it starts with both ends and adds the point that is furthest off.
 */
function thin(points: readonly number[]): Point[] {
  const all: Point[] = [];
  for (let i = 0; i < points.length; i += 2) {
    all.push([onGrid(points[i], PRINT.width), onGrid(points[i + 1], PRINT.height)]);
  }
  const limit = TOLERANCE / GRID;
  const kept = [...new Set([0, all.length - 1])];
  for (;;) {
    const missing: number[] = [];
    for (let i = 1; i < kept.length; i++) {
      const [from, to] = [kept[i - 1], kept[i]];
      // The pen's curves here: from the middle before `from`, past both, to the middle after `to`.
      const line = curve(all, kept, i);
      let [worst, furthest] = [limit, -1];
      for (let j = from; j <= to; j++) {
        const off = distance(all[j], line);
        if (off > worst && j !== from && j !== to) [worst, furthest] = [off, j];
        // A corner that got cut off comes back with a point close to it.
        else if (off > worst && to - from > 1) [worst, furthest] = [off, j === from ? from + 1 : to - 1];
      }
      if (furthest >= 0) missing.push(furthest);
    }
    if (missing.length === 0) return kept.map((i) => all[i]);
    kept.push(...missing);
    kept.sort((a, b) => a - b);
  }
}

const onGrid = (value: number, size: number) =>
  Math.round(Math.min(size + 400, Math.max(-400, value)) / GRID);

/** The line around the step from kept[i - 1] to kept[i], as short straight pieces. */
function curve(all: Point[], kept: number[], i: number): Point[] {
  const point = (k: number) => all[kept[Math.min(kept.length - 1, Math.max(0, k))]];
  const middle = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const line: Point[] = [];
  for (const k of [i - 1, i]) {
    const from = middle(point(k - 1), point(k));
    const to = middle(point(k), point(k + 1));
    for (let t = 0; t <= 1; t += 0.125) {
      const [a, b, c] = [(1 - t) * (1 - t), 2 * (1 - t) * t, t * t];
      line.push([
        a * from[0] + b * point(k)[0] + c * to[0],
        a * from[1] + b * point(k)[1] + c * to[1],
      ]);
    }
  }
  return line;
}

function distance([x, y]: Point, line: Point[]): number {
  let nearest = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [[x0, y0], [x1, y1]] = [line[i - 1], line[i]];
    const [dx, dy] = [x1 - x0, y1 - y0];
    const along = ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1);
    const t = Math.min(1, Math.max(0, along));
    nearest = Math.min(nearest, Math.hypot(x - x0 - t * dx, y - y0 - t * dy));
  }
  return nearest;
}
