import type { Label } from "./read.ts";
export type Prediction = { label: Label; score: number; model: string; version: string };
import { otherShapes } from "./features.mjs";
import { verify, InputError } from "./proof.ts";
import type { Proof, Pair, Problem, Facts, Task, Trend } from "./proof.ts";
import { parse, serialize } from "./rational.ts";

export type Draft = {
  question: string;
  description: string;
  sourcePoints: [Pair, Pair];
  sourceLabels?: Record<string, Pair>;
};
type Evidence = {
  text: string;
  start: number;
  fact: string;
  kind: "point" | "slope" | "direction";
};
type Scan = {
  label: Label;
  model: string;
  version: string;
  score: number;
  evidence: Evidence[];
  facts: Facts;
  issue?: string;
};
type Entry = { tool: string; detail: string };
export type Report = {
  task: Task | null;
  verdict: Proof["verdict"];
  teacherAction: Proof["teacherAction"];
  reason: string;
  scan: Scan;
  trace: Entry[];
  proof?: Omit<Proof, "repair">;
  repair?: { description: string; answer: string; proof: Proof; scan: Scan };
};
export type Completed = Report & { run: string };
function supportedQuestion(q: string): Task | null {
  const t = q
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[?.!]+$/, "")
    .replace(/\s+/g, " ");
  if (
    /^(?:(?:what is|what's|find|calculate|determine|compute|work out) (?:the |its |this line's )?)?(?:slope|gradient|rate of change)(?: of (?:this |the |a )?(?:straight )?line)?$/.test(
      t,
    )
  )
    return "slope";
  if (
    /^(?:does (?:this |the |a )?(?:straight )?line (?:rise or fall|go up or down|increase or decrease)|is (?:the |this )?line (?:rising or falling|increasing or decreasing)|direction)(?: from left to right)?$/.test(
      t,
    )
  )
    return "direction";
  if (
    /\b(?:read|locate|plot|coordinates? of)\b/.test(t) &&
    /\b(?:grid|point|graph|coordinates?)\b/.test(t)
  )
    return "read";
  return null;
}
const fields = (obj: unknown, allowed: string[]) =>
  !!obj &&
  typeof obj === "object" &&
  !Array.isArray(obj) &&
  Object.keys(obj).every((k) => allowed.includes(k));
export function validate(data: unknown): Draft {
  const d = data as Draft;
  if (
    !fields(d, ["question", "description", "sourcePoints", "sourceLabels"]) ||
    typeof d.question !== "string" ||
    !d.question.trim() ||
    d.question.length > 160 ||
    typeof d.description !== "string" ||
    d.description.trim().length < 3 ||
    d.description.length > 360
  )
    throw new InputError("Enter a question and a description between 3 and 360 characters.");
  function pair(p: unknown, name: string): Pair {
    if (!Array.isArray(p) || p.length !== 2)
      throw new InputError("Each source point needs two coordinates.");
    return p.map((v, i) => {
      if (typeof v === "number" && Number.isFinite(v)) v = String(v);
      parse(v, name + (i ? " y" : " x"));
      return (v as string).trim();
    }) as Pair;
  }
  if (!Array.isArray(d.sourcePoints) || d.sourcePoints.length !== 2)
    throw new InputError("Confirm two source points.");
  if (d.sourceLabels !== undefined) {
    if (!fields(d.sourceLabels, ["P"]) || !d.sourceLabels.P)
      throw new InputError("Only point P is supported for grid reading.");
    pair(d.sourceLabels.P, "Point P");
  }
  return {
    question: d.question.trim(),
    description: d.description.trim(),
    sourcePoints: [pair(d.sourcePoints[0], "Source A"), pair(d.sourcePoints[1], "Source B")],
  };
}
const words: Record<string, string> = {
  zero: "0",
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  "one half": "1/2",
  "one third": "1/3",
};
const digits = String.raw`[+−-]?(?:\d+\s*\/\s*[+−-]?\d+|\d*\.\d+|\d+)`;
const amount =
  "(?:(?:negative|minus|positive)\\s+)?(?:" +
  digits +
  "|one half|one third|zero|one|two|three|four|five|six|seven|eight|nine|ten)(?![\\w/]|\\.\\d)";
const pairPattern = "\\(\\s*(" + digits + ")\\s*,\\s*(" + digits + ")\\s*\\)";
function value(s: string) {
  const sign = /^(negative|minus)\s/i.test(s) ? "-" : "";
  const body = s.toLowerCase().replace(/^(negative|minus|positive)\s+/, "");
  const raw = sign + (words[body] ?? body);
  parse(raw, "Number in the description");
  return raw.replace(/\s/g, "").replaceAll("−", "-");
}
const norm = (v: string) => serialize(parse(v, "Clue"));
const asPoint = (p: Pair) => "(" + p.map(norm).join(", ") + ")";

// This pass can see only the wording and the requested skill. In particular,
// a source point cannot become an unstated feature of a learner's description.
function extract(text: string, task: Task | null, prediction: Prediction): Scan {
  const { label, score, model, version } = prediction;
  const facts: Facts = { points: [] },
    evidence: Evidence[] = [];
  const out: Scan = { label, score, model, version: String(version), facts, evidence };
  const stop = (issue: string) => {
    evidence.sort((a, b) => a.start - b.start);
    return { ...out, issue };
  };
  if (!task || task === "read") return out;
  if (otherShapes.test(text) || label === "unsupported" || score < 0.56)
    return stop(
      "The reader could not identify one supported straight line. Ask a teacher to check the wording.",
    );
  if (
    /\b(?:not|or|no|never|neither|except|without|unknown|missing|approximately|about|maybe|roughly|between|right\s+to\s+left|might|could|unless|if|but|below|above|under|over|per)\b|n['’]t\b/i.test(
      text,
    )
  )
    return stop(
      "The wording includes a qualification or alternative. Confirm the intended clues before calculating.",
    );
  // The subject of "as x increases" is x, not the line. Keep offsets
  // stable because teacher highlights refer to the original UTF-16 string.
  const asX = /\b(?:as|when)\s+(?:the\s+)?x(?:[- ]value)?\s+(?:increases|grows)\b/gi;
  // A non-space sentinel prevents a later match from swallowing an earlier clue.
  const mask = "\u0000";
  if (text.includes(mask)) return stop("Please remove the invalid character from the description.");
  let rest = text.replace(asX, (fragment) => mask.repeat(fragment.length));
  const independentX = rest !== text;
  function take(pattern: string, kind: Evidence["kind"], decode: (m: RegExpExecArray) => string) {
    const re = new RegExp(pattern, "gi");
    let m: RegExpExecArray | null;
    while ((m = re.exec(rest))) {
      const fact = decode(m);
      evidence.push({
        start: m.index,
        text: text.slice(m.index, m.index + m[0].length),
        kind,
        fact,
      });
      rest = rest.slice(0, m.index) + mask.repeat(m[0].length) + rest.slice(m.index + m[0].length);
    }
  }
  function point(x: string, y: string) {
    const p: Pair = [value(x), value(y)];
    facts.points.push(p);
    return asPoint(p);
  }
  function direction(t: Trend) {
    if (facts.direction && facts.direction !== t)
      throw new InputError(
        "The description gives conflicting directions. Confirm the intended direction.",
      );
    facts.direction = t;
    return t;
  }
  try {
    const points = () => {
      take(
        "\\b(?:the\\s+)?(vertical|horizontal|[xy])[- ](?:axis|intercept)\\s*(?:at|of|equals|is|=|:)\\s*" +
          pairPattern,
        "point",
        (m) => {
          if (norm(value(m[/^(vertical|y)$/i.test(m[1]) ? 2 : 3])) !== "0")
            throw new InputError("The stated crossing is off the named axis. Confirm that point.");
          return point(m[2], m[3]);
        },
      );
      take("(?:\\b[abpq]\\s*)?" + pairPattern, "point", (m) => point(m[1], m[2]));
      take(
        "\\b(?:the\\s+)?(vertical|horizontal|[xy])[- ](?:axis|intercept)\\s*(?:at|of|equals|is|=|:)\\s*(?:([xy])\\s*=\\s*)?(" +
          amount +
          ")",
        "point",
        (m) => {
          const vertical = /^(vertical|y)$/i.test(m[1]);
          if (m[2] && m[2].toLowerCase() !== (vertical ? "y" : "x"))
            throw new InputError("The axis name and coordinate disagree. Confirm the crossing.");
          return vertical ? point("0", m[3]) : point(m[3], "0");
        },
      );
      take("\\borigin\\b", "point", () => point("0", "0"));
    };
    const slope = () => {
      take(
        "\\b(?:slope|gradient|rate of change)\\b\\s*(?:(?:of|is|equals|measures|=|:)\\s*)?(" +
          amount +
          ")",
        "slope",
        (m) => {
          const n = value(m[1]);
          if (facts.slope !== undefined && norm(facts.slope) !== norm(n))
            throw new InputError("The wording gives different slopes. Confirm the intended value.");
          facts.slope = n;
          return "Slope " + norm(n);
        },
      );
    };
    const trend = () => {
      take(
        "\\b(?:rises?|rising|climbs?|ascends?|ascending|increases?|increasing|(?:slopes?\\s+|slants?\\s+)?upwards?|goes up|positive (?:slope|gradient)|(?:slope|gradient) is positive)\\b",
        "direction",
        () => direction("rises"),
      );
      take(
        "\\b(?:falls?|falling|descends?|descending|decreases?|decreasing|(?:slopes?\\s+|slants?\\s+)?downwards?|goes down|negative (?:slope|gradient)|(?:slope|gradient) is negative)\\b",
        "direction",
        () => direction("falls"),
      );
      take("\\b(?:level|flat|horizontal(?![- ]axis))\\b", "direction", () => direction("level"));
    };
    // The classifier chooses the first tool. Audit the other kinds of fact
    // before drawing a conclusion, since a description can contain several.
    const plan = {
      points: [points, trend, slope],
      slope: [slope, points, trend],
      partial: [trend, points, slope],
    };
    for (const tool of plan[label]) tool();
  } catch (e) {
    if (e instanceof InputError) return stop(e.message);
    throw e;
  }
  evidence.sort((a, b) => a.start - b.start);
  // Disallow residual quantities and unfamiliar qualifiers. A partial parse is
  // not sufficient evidence for a safe rewrite.
  if (independentX && !facts.direction)
    return stop("Describe how the line changes as x increases.");
  const unexplained = rest
    .replaceAll(mask, " ")
    .toLowerCase()
    .replace(/\btwo\s+(?=points\b)/g, " ")
    .replace(/\b(?:moving\s+)?(?:from\s+)?left\s+to\s+right\b/g, " ")
    .replace(/\b(?:the\s+)?graph\s+(?:shows|depicts)\b/g, " ")
    .replace(/\b(?:same|are|both|then|also)\b/g, (word) => (facts.points.length >= 2 ? " " : word))
    .replace(
      /\b(?:a|an|the|it|its|this|there|is|has|and|with|of|that|which|at|on|in|by|to|straight|line|graph|linear|point|points|coordinates|coordinate|pair|pairs|marked|marks|drawn|shown|passes|pass|passing|runs|goes|through|crosses|crossing|intersects|intersecting|cuts|meets|hits|starts|begins|ends|from|connects|connecting|contains|joins|joining|includes|lies|lie|along)\b/g,
      " ",
    )
    .replace(/[\s,.;:]/g, "");
  if (unexplained || facts.points.length > 8 || !evidence.length)
    return stop(
      "Some wording could not be matched to exact clues. Use points such as (0, 1), a direction, an axis crossing or an explicit slope.",
    );
  if (
    (label === "points" && facts.points.length < 2) ||
    (label === "slope" && !facts.slope && !facts.direction)
  )
    return stop("The reader and the extracted clues disagree. Check the original words.");
  return out;
}
const routes = {
  points: "Locate coordinates",
  slope: "Check a stated slope",
  partial: "Find partial clues",
  unsupported: "Check scope",
};
export function reviewDraft(data: unknown, predict: (description: string) => Prediction): Report {
  const { question, description, sourcePoints: source } = validate(data);
  const task = supportedQuestion(question);
  const scan = extract(description, task, predict(description));
  const trace: Entry[] = [];
  const log = (tool: string, detail: string) => trace.push({ tool, detail });
  log(
    "Read the question",
    task === "direction"
      ? "Compare direction"
      : task === "slope"
        ? "Calculate slope"
        : task === "read"
          ? "Read a graph"
          : "Unrecognized task",
  );
  log(scan.model + " " + scan.version, routes[scan.label as keyof typeof routes]);
  const base = { task, scan, trace };
  function pause(reason: string): Report {
    log("Teacher review", reason);
    return { ...base, verdict: "needs_review", teacherAction: "review_task", reason };
  }
  if (!task)
    return pause(
      "This question is outside the supported slope and direction tasks. A teacher should check the skill being assessed.",
    );
  if (task === "read")
    return pause(
      "Reading a point from the grid is the skill being tested. Giving its coordinates would supply the answer.",
    );
  if (scan.issue) return pause(scan.issue);
  log("Extract clues", scan.evidence.map((e) => e.fact).join(" · "));
  const problem: Problem = { source, facts: scan.facts, task };
  const { repair: proposal, ...proof } = verify(problem);
  log(
    "Check the source",
    proof.conflicts.length
      ? proof.reason
      : !proof.source
        ? "Source requires review."
        : "Checked " +
          proof.uniquePoints +
          " distinct point" +
          (proof.uniquePoints === 1 ? "" : "s") +
          " and all stated constraints.",
  );
  if (proof.verdict === "ambiguous")
    log("Find two examples", proof.witnesses.map((l) => "Slope " + l.slope).join(" · "));
  else if (proof.verdict !== "contradiction")
    log(
      proof.verdict === "answer_revealed" ? "Check for an answer clue" : "Check the task",
      proof.reason,
    );
  const report: Report = {
    ...base,
    proof,
    verdict: proof.verdict,
    teacherAction: proof.teacherAction,
    reason: proof.reason,
  };
  if (proof.teacherAction !== "review_repair") return report;
  if (!proposal) return pause("A verified revision could not be constructed.");
  log("Propose an edit", "Use two confirmed points and leave the calculation to the learner.");
  const again = extract(proposal.description, task, predict(proposal.description));
  if (
    !again.issue &&
    again.label === "points" &&
    again.facts.points.length === 2 &&
    !again.facts.slope &&
    !again.facts.direction
  ) {
    log("Read the edit again", again.evidence.map((e) => e.text).join(" and "));
    const checked = verify({ ...problem, facts: again.facts });
    const answer = task === "slope" ? proof.source?.slope : proof.source?.direction;
    if (
      checked.verdict === "sufficient" &&
      checked.answer !== undefined &&
      checked.answer === answer &&
      checked.answer === proposal.answer
    ) {
      log(
        "Verify the edit",
        task === "slope" ? "One slope, " + answer + "." : "One direction, " + answer + ".",
      );
      return {
        ...report,
        repair: { description: proposal.description, answer, proof: checked, scan: again },
      };
    }
  }
  return pause(
    "The proposed wording could not be verified a second time. Keep the original pending teacher review.",
  );
}
