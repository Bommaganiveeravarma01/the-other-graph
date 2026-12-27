import {
  add,
  div,
  exact,
  mul,
  parse,
  same,
  serialize as str,
  sign,
  sub,
  InputError,
} from "./rational.ts";
import type { Rational as Q } from "./rational.ts";

export type Pair = [string, string];
export type Trend = "rises" | "falls" | "level";
export type Task = "slope" | "direction" | "read";
export type Facts = { points: Pair[]; direction?: Trend; slope?: string };
export type Problem = { task: Task; source: [Pair, Pair]; facts: Facts };
export type Line = { slope: string; intercept: string };
type Source = Line & { run: string; rise: string; direction: Trend; points: [Pair, Pair] };
type Verdict = "ambiguous" | "answer_revealed" | "sufficient" | "contradiction" | "needs_review";
type Action = "keep_original" | "review_repair" | "confirm_source" | "review_task";
type Conflict = {
  kind: "point" | "direction" | "slope";
  x?: string;
  given: string;
  expected: string;
};
export type Proof = {
  verdict: Verdict;
  teacherAction: Action;
  reason: string;
  source?: Source;
  witnesses: Line[];
  visible: Pair[];
  uniquePoints: number;
  repeats: number;
  conflicts: Conflict[];
  answer?: string;
  repair?: { facts: Facts; description: string; verdict: "sufficient"; answer: string };
};
type P = [Q, Q];
type Normal = { points: P[]; slope?: Q; direction?: Trend };
const point = (p: P): Pair => [str(p[0]), str(p[1])];
const trend = (m: Q): Trend => (sign(m) > 0 ? "rises" : sign(m) < 0 ? "falls" : "level");
const at = (line: Line, x: Q) => add(mul(exact(line.slope), x), exact(line.intercept));
export const valueAt = (line: Line, x: string) => str(at(line, exact(x)));
export const delta = (a: string, b: string) => str(sub(exact(a), exact(b)));
function through([x, y]: P, m: Q): Line {
  return { slope: str(m), intercept: str(sub(y, mul(m, x))) };
}
function join(a: P, b: P) {
  const run = sub(b[0], a[0]);
  const rise = sub(b[1], a[1]);
  if (!sign(run)) return;
  const slope = div(rise, run);
  return {
    ...through(a, slope),
    run: str(run),
    rise: str(rise),
    direction: trend(slope),
    points: [point(a), point(b)] as [Pair, Pair],
  };
}
function check(line: Line, f: Normal): Conflict[] {
  const conflicts: Conflict[] = [];
  for (const [x, y] of f.points) {
    const value = at(line, x);
    if (!same(y, value))
      conflicts.push({ kind: "point", x: str(x), given: str(y), expected: str(value) });
  }
  if (f.slope && line.slope !== str(f.slope))
    conflicts.push({ kind: "slope", given: str(f.slope), expected: line.slope });
  const actual = trend(exact(line.slope));
  if (f.direction && f.direction !== actual)
    conflicts.push({ kind: "direction", given: f.direction, expected: actual });
  return conflicts;
}

// Construct examples in the learner's information set. No source parameter belongs here.
// With at most one point, choose a slope and solve b=y−mx. Without a point
// the intercept is free. Two different x-values, an explicit slope or a level
// line each determine m. Never deduce uniqueness by failing to find an example.
function alternatives(f: Normal, task: Task): Line[] {
  if (f.points.length >= 2 || f.slope || f.direction === "level") return [];
  const anchor: P = f.points[0] ?? [exact("0"), exact("0")];
  const choices =
    task === "direction" ? ["2", "-2"] : f.direction === "falls" ? ["-2", "-3"] : ["2", "3"];
  const result = choices.map((m) => through(anchor, exact(m)));
  const answers = result.map((l) => (task === "direction" ? trend(exact(l.slope)) : l.slope));
  if (answers[0] === answers[1] || result.some((line) => check(line, f).length !== 0)) return [];
  return result;
}
function pair(p: unknown, name: string): P {
  if (!Array.isArray(p) || p.length !== 2) throw new InputError(name + " needs an x and a y.");
  return [parse(p[0], name + " x"), parse(p[1], name + " y")];
}
function fields(input: unknown, keys: string[]) {
  return (
    !!input &&
    typeof input === "object" &&
    !Array.isArray(input) &&
    Object.keys(input).every((k) => keys.includes(k))
  );
}
function prepare(input: Problem) {
  if (
    !fields(input, ["source", "facts", "task"]) ||
    !["slope", "direction", "read"].includes(input.task)
  )
    throw new InputError("Choose a supported question.");
  const { source: s, facts: f } = input;
  if (!Array.isArray(s) || s.length !== 2)
    throw new InputError("Enter two confirmed source points.");
  if (
    !fields(f, ["points", "slope", "direction"]) ||
    !Array.isArray(f.points) ||
    f.points.length > 8
  )
    throw new InputError("Use up to eight visible points, a slope and a direction.");
  if (f.direction !== undefined && !["rises", "falls", "level"].includes(f.direction))
    throw new InputError("Choose a supported direction.");
  const source: [P, P] = [pair(s[0], "Source A"), pair(s[1], "Source B")];
  const points = f.points.map((p, i) => pair(p, "Visible point " + (i + 1)));
  const distinct = [...new Map(points.map((p) => [point(p).join(","), p])).values()];
  const facts: Normal = {
    points: distinct,
    direction: f.direction,
    slope: f.slope === undefined ? undefined : parse(f.slope, "Stated slope"),
  };
  return { source, facts, repeats: points.length - distinct.length };
}
function decide(input: Problem): Proof {
  const {
    source: [a, b],
    facts: f,
    repeats,
  } = prepare(input);
  const task = input.task,
    source = join(a, b),
    count = f.points.length;
  const base = {
    source,
    visible: f.points.map(point),
    uniquePoints: count,
    repeats,
    conflicts: [] as Conflict[],
    witnesses: [] as Line[],
  };
  const review = (reason: string): Proof => ({
    ...base,
    verdict: "needs_review",
    teacherAction: "review_task",
    reason,
  });
  if (task === "read")
    return review(
      "Reading a position from a grid is the skill being tested. Giving its coordinates would supply the answer.",
    );
  if (!source)
    return review(
      same(a[1], b[1])
        ? "Both source points are the same. Confirm a second, distinct point."
        : "Both source points have the same x-value. A vertical line has no finite slope.",
    );
  if (task === "direction" && source.direction === "level")
    return review("The source is horizontal. Neither “rise” nor “fall” is a valid answer.");
  const conflicts = check(source, f);
  if (conflicts.length) {
    const c = conflicts[0];
    const reason =
      c.kind === "point"
        ? "At x = " +
          c.x +
          ", the description gives " +
          c.given +
          " but the source gives " +
          c.expected +
          "."
        : c.kind === "slope"
          ? "The stated slope is " + c.given + " but the source slope is " + c.expected + "."
          : "The stated direction (" +
            c.given +
            ") conflicts with the source (" +
            c.expected +
            ").";
    return {
      ...base,
      conflicts,
      verdict: "contradiction",
      teacherAction: "confirm_source",
      reason: reason + " Confirm the source before editing.",
    };
  }
  if ((task === "slope" && f.slope) || (task === "direction" && f.direction)) {
    return {
      ...base,
      verdict: "answer_revealed",
      teacherAction: "review_repair",
      reason:
        task === "slope"
          ? "The description states the exact slope. Leave the calculation to the learner."
          : "The description directly says the line " +
            f.direction +
            ". That gives away the direction.",
    };
  }
  // Every point has already passed the source check, so distinct points must
  // have distinct x-values in the supported nonvertical domain.
  if (count >= 2 || f.slope || f.direction === "level") {
    const line = count >= 2 ? join(f.points[0], f.points[1]) : undefined;
    const m = line?.slope ?? (f.slope ? str(f.slope) : f.direction === "level" ? "0" : undefined);
    if (m === undefined || m !== source.slope)
      return review("The stated clues did not produce a consistent proof.");
    const answer = task === "direction" ? trend(exact(m)) : m;
    return {
      ...base,
      answer,
      verdict: "sufficient",
      teacherAction: "keep_original",
      reason:
        count >= 2
          ? "Two visible points have different x-values. They fix one slope, " + m + "."
          : f.direction === "level"
            ? "Every level line has slope 0, even if its height is unknown."
            : "The sign of the stated slope determines the direction.",
    };
  }
  const witnesses = alternatives(f, task);
  if (witnesses.length !== 2)
    return review("Could not establish two answers or a unique slope. Check the clues.");
  const lead = repeats
    ? "Repeated coordinates count once. "
    : count === 1
      ? "One point leaves the slope open. "
      : "No point is fixed. ";
  return {
    ...base,
    witnesses,
    verdict: "ambiguous",
    teacherAction: "review_repair",
    reason:
      lead +
      (task === "direction"
        ? "A rising line and a falling line both fit."
        : "For example, slopes " +
          witnesses[0].slope +
          " and " +
          witnesses[1].slope +
          " both fit the learner’s clues."),
  };
}

export function verify(input: Problem): Proof {
  const result = decide(input);
  if (result.teacherAction !== "review_repair" || !result.source) return result;
  // Prefer retaining a compatible learner point; never give a direct slope or direction.
  const { facts } = prepare(input);
  const visible = facts.points[0];
  const [a, b] = input.source;
  const first = visible ? input.facts.points[0] : a;
  const second = visible && same(visible[0], parse(b[0], "x")) ? a : b;
  const clean = (p: Pair): Pair =>
    p.map((s) => s.trim().replaceAll("−", "-").replace(/\s/g, "")) as Pair;
  const revision: Facts = { points: [clean(first), clean(second)] };
  const checked = decide({ ...input, facts: revision });
  if (checked.verdict === "sufficient" && checked.answer !== undefined) {
    result.repair = {
      facts: revision,
      description:
        "A straight line passes through " +
        revision.points.map((p) => "(" + p.join(", ") + ")").join(" and ") +
        ".",
      verdict: "sufficient",
      answer: checked.answer,
    };
  }
  return result;
}
export { InputError };
