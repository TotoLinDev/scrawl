/**
 * Draws the ready-made designs with the same pens visitors have, and packs them like a turn in a link.
 * Usage: node --experimental-transform-types scripts/designs.mjs > src/lib/designs.ts
 */
import { registerHooks } from "node:module";

registerHooks({
  resolve: (name, context, next) => next(/^\.\/\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { packTurn } = await import("../src/lib/pack.ts");
const { COLOURS } = await import("../src/lib/pen.ts");

const [blue, pink, red, green, orange, black] = COLOURS.map(({ hex }) => hex);
const [MEDIUM, THICK] = [34, 72]; // Thin lines blur in a try-on.
const white = "eraser"; // The cloth shows through.
const X = 608; // The middle of both tees.

const stroke = (ink, width, points) => ({ ink, width, points: points.flat().map(Math.round) });
const range = (count, make) => Array.from({ length: count }, (_, i) => make(i));

/** A soft line through all points. */
function soft(points, closed = false) {
  const at = (i) =>
    closed ? points[(i + points.length) % points.length] : points[Math.min(points.length - 1, Math.max(0, i))];
  const line = [];
  for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let t = 0; t < 1; t += 0.1) {
      line.push(
        [0, 1].map(
          (k) =>
            0.5 *
            (2 * b[k] +
              (c[k] - a[k]) * t +
              (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
              (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3),
        ),
      );
    }
  }
  line.push(closed ? line[0] : points.at(-1));
  return line;
}

/** A straight-sided line with enough points to keep its corners. */
function sharp(points, closed = false) {
  const all = closed ? [...points, points[0]] : points;
  const line = [];
  for (let i = 1; i < all.length; i++) {
    const [[x0, y0], [x1, y1]] = [all[i - 1], all[i]];
    for (const t of [0, 0.04, 0.5, 0.96]) line.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
  }
  line.push(all.at(-1));
  return line;
}

const oval = (x, y, rx, ry = rx, from = 0, to = 360) =>
  range(41, (i) => {
    const a = ((from + ((to - from) * i) / 40) * Math.PI) / 180;
    return [x + rx * Math.cos(a), y + ry * Math.sin(a)];
  });

/** Colours a shape in: around its edge, then to and fro. */
function fill(ink, shape, width = THICK) {
  const strokes = [stroke(ink, MEDIUM, shape)];
  const [top, bottom] = [Math.min(...shape.map((p) => p[1])), Math.max(...shape.map((p) => p[1]))];
  const inset = width / 2 - 16;
  let open = [];
  for (let y = top + inset; y <= bottom - inset + width * 0.35; y += width * 0.5) {
    const level = Math.min(y, bottom - inset);
    const cuts = [];
    shape.forEach(([x1, y1], i) => {
      const [x0, y0] = shape[(i || shape.length) - 1];
      if (y0 <= level !== y1 <= level) cuts.push(x0 + ((level - y0) / (y1 - y0)) * (x1 - x0));
    });
    cuts.sort((a, b) => a - b);
    const spans = [];
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      const [from, to] = [cuts[i] + inset, cuts[i + 1] - inset];
      if (to > from) spans.push([from, to]);
    }
    const next = [];
    for (const [from, to] of spans) {
      const line = open.find(({ span }) => span[0] < to && span[1] > from && !next.some((n) => n.points === span.points));
      const usable = line && spans.length === open.length ? line : null;
      const points = usable?.points ?? [];
      points.push(...(points.length / 2) % 2 ? [[to, level], [from, level]] : [[from, level], [to, level]]);
      next.push({ span: [from, to], points });
      if (!usable) strokes.push(points);
    }
    open = next;
  }
  return strokes.map((s) => (Array.isArray(s) ? stroke(ink, width, s) : s));
}

const mirror = (points) => points.map(([x, y]) => [2 * X - x, y]);

function cherries() {
  const cherry = (x, y, r) => [
    ...fill(red, soft([[x - r, y - 10], [x - r * 0.6, y - r * 0.85], [x, y - r * 0.72], [x + r * 0.6, y - r * 0.85], [x + r, y - 10], [x + r * 0.62, y + r * 0.8], [x, y + r], [x - r * 0.62, y + r * 0.8]], true)),
    stroke(white, MEDIUM, oval(x, y, r * 0.62, r * 0.62, 190, 245)),
  ];
  const leaf = soft([[640, 372], [720, 300], [850, 300], [915, 372], [820, 430], [705, 425]], true);
  return [
    stroke(green, MEDIUM, soft([[640, 372], [560, 480], [500, 640]])),
    stroke(green, MEDIUM, soft([[640, 372], [715, 520], [740, 690]])),
    ...fill(green, leaf),
    ...cherry(478, 760, 138),
    ...cherry(752, 822, 138),
  ];
}

function bow() {
  const loop = soft([[X - 40, 520], [X - 130, 420], [X - 262, 372], [X - 300, 520], [X - 262, 668], [X - 130, 620]], true);
  const tail = soft([[X - 30, 575], [X - 95, 720], [X - 190, 890], [X - 120, 872], [X - 62, 925], [X - 20, 760], [X + 6, 600]], true);
  const crease = soft([[X - 78, 520], [X - 140, 505], [X - 196, 512]]);
  return [
    ...fill(pink, tail), ...fill(pink, mirror(tail)),
    stroke(red, MEDIUM, tail), stroke(red, MEDIUM, mirror(tail)),
    ...fill(pink, loop), ...fill(pink, mirror(loop)),
    stroke(red, MEDIUM, loop), stroke(red, MEDIUM, mirror(loop)),
    stroke(red, MEDIUM, crease), stroke(red, MEDIUM, mirror(crease)),
    ...fill(red, soft([[X - 52, 470], [X + 52, 470], [X + 60, 525], [X + 50, 588], [X - 50, 588], [X - 60, 525]], true)),
  ];
}

function flowers() {
  const flower = (x, y, r, petals, middle, turn = 0) => [
    ...range(5, (i) => {
      const a = ((turn + i * 72) * Math.PI) / 180;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const [w, n] = [r * 0.3, r * 0.62];
      return stroke(petals, THICK, oval(x + n * c, y + n * s, w * 0.75, w * 0.75));
    }),
    ...fill(petals, oval(x, y, r * 0.34)),
    ...fill(middle, oval(x, y, r * 0.16)),
  ];
  return [
    ...flower(430, 420, 150, pink, orange, 12),
    ...flower(800, 385, 125, blue, pink, 40),
    ...flower(650, 660, 165, orange, red, 0),
    ...flower(368, 800, 130, green, orange, 30),
    ...flower(868, 850, 145, pink, blue, 20),
    ...flower(585, 985, 125, blue, orange, 50),
  ];
}

function sunset() {
  const band = (ink, off) =>
    stroke(ink, THICK, soft([[262, 400 + off], [390, 385 + off], [530, 480 + off], [690, 640 + off], [830, 690 + off], [948, 655 + off]]));
  const wide = (ink, off) => [band(ink, off), band(ink, off + 40)];
  return [...wide(pink, -60), ...wide(red, 50), ...wide(orange, 160), ...wide(blue, 270)];
}

function flame() {
  const at = (points) => soft(points.map(([x, y]) => [X + x, y]), true);
  const outer = at([[0, 1010], [-140, 985], [-232, 880], [-244, 745], [-208, 630], [-196, 520], [-140, 625], [-92, 655], [-76, 580], [-80, 470], [-28, 350], [62, 262], [48, 385], [96, 480], [140, 560], [166, 590], [192, 480], [240, 610], [254, 750], [234, 880], [142, 985]]);
  const inner = at([[0, 975], [-104, 940], [-146, 845], [-120, 745], [-62, 680], [-24, 590], [14, 505], [30, 630], [84, 700], [128, 770], [138, 860], [100, 940]]);
  const core = at([[0, 925], [-52, 890], [-44, 820], [4, 740], [46, 820], [52, 890]]);
  return [...fill(red, outer), ...fill(orange, inner), ...fill(white, core)];
}

function eightBall() {
  const [y, r] = [560, 205];
  const star = (x, y0, s, ink) => fill(ink, sharp([[x, y0 - s], [x + s * 0.28, y0 - s * 0.28], [x + s, y0], [x + s * 0.28, y0 + s * 0.28], [x, y0 + s], [x - s * 0.28, y0 + s * 0.28], [x - s, y0], [x - s * 0.28, y0 - s * 0.28]], true), MEDIUM);
  return [
    ...fill(black, oval(X, y, r)),
    ...fill(white, oval(X + 8, y - 28, 88)),
    stroke(black, MEDIUM, oval(X + 8, y - 60, 27, 25)),
    stroke(black, MEDIUM, oval(X + 8, y + 6, 34, 30)),
    stroke(white, MEDIUM, oval(X, y, r * 0.8, r * 0.8, 195, 225)),
    ...star(862, 350, 84, red), ...star(362, 806, 70, blue),
  ];
}

function meltdown() {
  // An ice lolly with a bite taken out, winking while it melts.
  const lolly = soft([[X - 196, 640], [X - 201, 420], [X - 171, 300], [X - 80, 246], [X + 23, 240], [X + 75, 262], [X + 71, 322], [X + 128, 338], [X + 139, 392], [X + 201, 408], [X + 203, 560], [X + 198, 720], [X + 182, 860], [X + 139, 866], [X + 119, 740], [X + 71, 716], [X - 64, 716], [X - 96, 770], [X - 139, 776], [X - 166, 706]], true);
  const stick = soft([[X - 42, 730], [X - 42, 930], [X, 966], [X + 42, 930], [X + 42, 730]]);
  return [
    ...fill(orange, stick), stroke(black, MEDIUM, stick),
    ...fill(pink, lolly), stroke(black, MEDIUM, lolly),
    ...fill(black, oval(X - 72, 470, 24, 40), MEDIUM),
    stroke(black, MEDIUM, soft([[X + 38, 486], [X + 76, 452], [X + 116, 480]])),
    stroke(black, MEDIUM, soft([[X - 70, 588], [X - 10, 622], [X + 60, 612], [X + 108, 560]])),
  ];
}

function snake() {
  const spine = soft([[330, 985], [520, 985], [740, 965], [838, 870], [760, 775], [560, 735], [410, 660], [375, 540], [450, 440], [590, 420], [690, 390]]);
  /** The spine, moved sideways. */
  const side = (by) =>
    spine.map(([x, y], i) => {
      const [[x0, y0], [x1, y1]] = [spine[Math.max(0, i - 1)], spine[Math.min(spine.length - 1, i + 1)]];
      const long = Math.hypot(x1 - x0, y1 - y0) || 1;
      const slim = Math.min(1, i / 25); // The tail runs to a point.
      return [x - ((y1 - y0) / long) * by * slim, y + ((x1 - x0) / long) * by * slim];
    });
  const band = (i) => stroke(orange, MEDIUM, [side(-40)[i], spine[i], side(40)[i]]);
  const head = soft([[640, 380], [672, 292], [760, 262], [835, 300], [840, 385], [765, 445], [680, 460]], true);
  return [
    stroke(red, MEDIUM, soft([[850, 345], [890, 352], [915, 318]])), stroke(red, MEDIUM, soft([[850, 345], [890, 352], [918, 385]])),
    stroke(black, THICK, side(-44)), stroke(black, THICK, side(44)), stroke(black, THICK, head),
    stroke(green, THICK, side(-22).slice(3)), stroke(green, THICK, side(22).slice(3)),
    ...[24, 33, 42, 51, 60, 69, 78, 87].map(band),
    ...fill(green, head),
    ...fill(white, oval(752, 340, 28), MEDIUM),
    stroke(black, MEDIUM, [[760, 338]]),
  ];
}

const designs = [
  ["women", "Cherries", cherries()], ["women", "Bow", bow()], ["women", "Flowers", flowers()], ["women", "Sunset", sunset()],
  ["men", "Flame", flame()], ["men", "Eight ball", eightBall()], ["men", "Meltdown", meltdown()], ["men", "Snake", snake()],
];
if (process.argv[2] === "--strokes") console.log(JSON.stringify(designs));
else {
  console.log(`import type { Cut } from "./cut";

/** Made by scripts/designs.mjs with the pens of the app, and packed like a turn in a link. */
export const DESIGNS: { cut: Cut; name: string; packed: string }[] = [`);
  for (const [cut, name, strokes] of designs) {
    console.log(`  {\n    cut: "${cut}",\n    name: "${name}",\n    packed:\n      "${packTurn(strokes)}",\n  },`);
  }
  console.log("];");
}
