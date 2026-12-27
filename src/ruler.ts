import type { Proof, Pair, Line } from "../server/proof.ts";
import { valueAt, delta } from "../server/proof.ts";
import { exact, sign, sub, add, div, mul, serialize, num, parse } from "../server/rational.ts";

const compare = (a: string, b: string) => sign(sub(exact(a), exact(b)));
const between = (a: string, b: string, i: number) =>
  serialize(add(exact(a), mul(exact(i + "/12"), sub(exact(b), exact(a)))));
const gap = (a: string, b: string) => delta(a, b).replace("-", "");
export const say = (n: string) =>
  n.replaceAll("-", "negative ").replaceAll("−", "negative ").replaceAll("/", " over ");

// The point to change is the one that was missing from the wording.
// The learner's anchor can be either A or B, including reversed input order.
export function editableEndpoint(proof?: Proof) {
  if (
    !proof?.source ||
    proof.verdict !== "ambiguous" ||
    proof.visible.length !== 1 ||
    proof.witnesses.length !== 2
  )
    return;
  const points = proof.source.points;
  const anchor = points.findIndex(
    (p) => p[0] === proof.visible[0][0] && p[1] === proof.visible[0][1],
  );
  if (anchor === -1) return;
  const index = anchor === 1 ? 0 : 1;
  const [x, y] = points[index];
  const heights = proof.witnesses.map((l) => valueAt(l, x));
  if (!heights.includes(y) || heights[0] === heights[1]) return;
  // An exact calculated height can be larger than the accepted entry format.
  try {
    for (const h of heights) parse(h, "Height");
  } catch {
    return;
  }
  return { index, x, y, heights };
}
export function ruler(proof: Proof, pin = false) {
  const source = proof.source!;
  const points = source.points;
  const target = points[proof.visible.length === 1 && proof.visible[0][0] === points[1][0] ? 0 : 1];
  const two = proof.witnesses.length === 2;
  const lines: Line[] = two ? proof.witnesses : [source];
  const matching = lines.findIndex(
    (l) => l.slope === source.slope && l.intercept === source.intercept,
  );
  // If neither witness fits the confirmed correction draw its actual line, too.
  const showSource = two && pin && matching < 0;
  const conflicts = proof.conflicts
    .filter((c) => c.kind === "point")
    .map((c) => [c.x!, c.given] as Pair);
  const xs = [...points, ...proof.visible].map((p) => p[0]).sort(compare);
  const left = xs[0],
    right = xs.at(-1)!;
  const all = showSource ? [...lines, source] : lines;
  const ys = [
    ...all.flatMap((l) => [valueAt(l, left), valueAt(l, right)]),
    ...conflicts.map((p) => p[1]),
  ].sort(compare);
  let low = ys[0],
    high = ys.at(-1)!;
  if (low === high) {
    low = delta(low, "1");
    high = delta(high, "-1");
  }
  // Only pixel positions are approximate. Insert a stop for the exact crossing,
  // including a shared point that is not a multiple of a twelfth of the range.
  const X = (s: string) => 67 + (323 * num(delta(s, left))) / num(delta(right, left));
  const Y = (s: string) => 235 - (190 * num(delta(s, low))) / num(delta(high, low));
  const steps = Array.from({ length: 13 }, (_, i) => between(left, right, i));
  const errors = [...new Set(conflicts.map(([x]) => x))].sort(compare);
  for (const x of errors) if (!steps.includes(x)) steps.push(x);
  steps.sort(compare);
  const marks = errors.map((x) => steps.indexOf(x));
  let joint = -1;
  if (two) {
    const [a, b] = lines;
    const x = serialize(
      div(sub(exact(b.intercept), exact(a.intercept)), sub(exact(a.slope), exact(b.slope))),
    );
    if (compare(x, left) >= 0 && compare(x, right) <= 0) {
      if (!steps.includes(x)) {
        steps.push(x);
        steps.sort(compare);
      }
      joint = steps.indexOf(x);
    }
  }
  const last = steps.length - 1;
  const distance = (x: string) => gap(valueAt(lines[0], x), valueAt(lines[1], x));
  const far = two && compare(distance(left), distance(right)) > 0 ? 0 : last;
  const closest = (pos: number) =>
    steps.reduce(
      (best, v, j) => (Math.abs(X(v) - pos) < Math.abs(X(steps[best]) - pos) ? j : best),
      0,
    );
  function at(index: number) {
    const x = steps[Math.min(last, Math.max(0, index))];
    const readings = all.map((l) => valueAt(l, x));
    const mismatches = conflicts
      .filter(([u]) => u === x)
      .map(([, v]) => ({ given: v, miss: gap(v, readings[0]) }));
    const exactGap = two ? gap(readings[0], readings[1]) : "";
    const overlap = two && exactGap === "0";
    const units = exactGap === "1" ? "unit" : "units";
    const description =
      "x equals " +
      say(x) +
      ". " +
      readings
        .map((y, i) => (two && i < 2 ? "Line " + (i + 1) : "Source") + " height " + say(y) + ".")
        .join(" ") +
      (two
        ? overlap
          ? " Both lines meet here."
          : " Gap " + say(exactGap) + " " + units + "."
        : mismatches
            .map((m) => " Description height " + say(m.given) + ". Difference " + say(m.miss) + ".")
            .join(""));
    return { x, readings, exactGap, overlap, description, units, mismatches };
  }
  return {
    source,
    points,
    two,
    lines,
    matching,
    showSource,
    target,
    marks,
    conflicts,
    left,
    right,
    mid: between(left, right, 6),
    low,
    high,
    X,
    Y,
    steps,
    last,
    joint,
    far,
    at,
    closest,
  };
}
