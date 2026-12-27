import { parse } from "../server/rational";
import { useMemo, useState, useRef, useLayoutEffect } from "react";
import type { ReactNode } from "react";
import {
  BadgeCheck,
  ChevronDown,
  CopyCheck,
  Eye,
  FlaskConical,
  Plus,
  RotateCcw,
  TriangleAlert,
  Undo2,
  X,
} from "lucide-react";
import type { Facts, Pair, Problem, Proof, Task, Trend } from "../server/proof";
import { InputError, verify } from "../server/proof";
import { Tracing } from "./Tracing";
import { Mascot } from "./Artwork";

export const defaultProblem = (height = 7): Problem => ({
  task: "slope",
  source: [
    ["0", "1"],
    ["3", String(height)],
  ],
  facts: { points: [["0", "1"]], direction: "rises" },
});
const examples: { name: string; data: Problem }[] = [
  { name: "Missing point", data: defaultProblem() },
  {
    name: "Fractional slope",
    data: {
      task: "slope",
      source: [
        ["0", "1"],
        ["4", "3"],
      ],
      facts: {
        points: [
          ["0", "1"],
          ["4", "3"],
        ],
      },
    },
  },
  {
    name: "Wrong height",
    data: {
      ...defaultProblem(),
      facts: {
        points: [
          ["0", "1"],
          ["3", "8"],
        ],
      },
    },
  },
  {
    name: "Repeated point",
    data: {
      ...defaultProblem(),
      facts: {
        points: [
          ["0", "1"],
          ["0", "1"],
        ],
      },
    },
  },
  { name: "Answer given", data: { ...defaultProblem(), facts: { points: [], slope: "2" } } },
  {
    name: "Two directions",
    data: { ...defaultProblem(), task: "direction", facts: { points: [["0", "1"]] } },
  },
  {
    name: "Falling line",
    data: {
      task: "slope",
      source: [
        ["-2", "4"],
        ["2", "1"],
      ],
      facts: { points: [["-2", "4"]], direction: "falls" },
    },
  },
  { name: "Grid reading", data: { ...defaultProblem(), task: "read" } },
];
export function Select({
  name,
  value,
  change,
  children,
}: {
  name: string;
  value: string;
  change: (v: string) => void;
  children: ReactNode;
}) {
  return (
    <span className="pick">
      <select aria-label={name} value={value} onChange={(e) => change(e.target.value)}>
        {children}
      </select>
      <ChevronDown aria-hidden="true" />
    </span>
  );
}
export function numberIssue(value: string, name: string) {
  try {
    parse(value, name);
    return "";
  } catch (e) {
    return e instanceof InputError ? e.message : "Check " + name;
  }
}
export function PointEntry({
  name,
  v,
  set,
  remove,
}: {
  name: string;
  v: Pair;
  set: (v: Pair) => void;
  remove?: () => void;
}) {
  return (
    <span className="pairInput">
      <span className="pairName">{name.replace("Source ", "").replace("Visible point ", "P")}</span>
      <span className="bracket">(</span>
      {["x", "y"].map((axis, index) => (
        <span className="axisInput" key={axis}>
          {index === 1 && <span>,</span>}
          <input
            aria-label={name + " " + axis}
            aria-invalid={numberIssue(v[index], name + " " + axis) ? true : undefined}
            aria-describedby={numberIssue(v[index], name + " " + axis) ? "valueError" : undefined}
            autoComplete="off"
            spellCheck={false}
            className={v[index].length > 4 ? "longNumber" : ""}
            placeholder={axis}
            value={v[index]}
            onFocus={(e) => e.target.select()}
            onChange={(e) => set(index ? [v[0], e.target.value] : [e.target.value, v[1]])}
          />
        </span>
      ))}
      <span className="bracket">)</span>
      {remove && (
        <button className="remove" aria-label={"Remove " + name.toLowerCase()} onClick={remove}>
          <X />
        </button>
      )}
    </span>
  );
}
function compute(input: Problem): { proof?: Proof; error?: string } {
  try {
    return { proof: verify(input) };
  } catch (e) {
    if (e instanceof InputError) return { error: e.message };
    throw e;
  }
}
function title(p: Proof | undefined, task: Task) {
  if (!p) return ["Check the", "values."];
  if (p.verdict === "ambiguous")
    return ["Two", task === "slope" ? "slopes fit." : "directions fit."];
  if (p.verdict === "sufficient")
    return ["One", task === "slope" ? "slope fits." : "direction fits."];
  if (p.verdict === "answer_revealed") return ["Answer", "given."];
  if (p.verdict === "contradiction") return ["Clues", "disagree."];
  return ["Teacher", "review."];
}
function operand(n: string) {
  return n.startsWith("-") || n.includes("/") ? "(" + n + ")" : n;
}
export function ProofLab({ start, seed }: { start: number; seed?: Problem }) {
  const [input, update] = useState<Problem>(() => seed ?? defaultProblem(start));
  const [previous, remember] = useState<Problem | null>(null);
  const [index, choose] = useState(!seed && start === 7 ? 0 : -1);
  const { proof, error } = useMemo(() => compute(input), [input]);
  const [lead, highlight] = title(proof, input.task);
  const { source, facts, task } = input;
  const truth = proof?.source;
  function edit(next: Problem) {
    choose(-1);
    remember(null);
    update(next);
  }
  function changeFacts(change: Partial<Facts>) {
    edit({ ...input, facts: { ...facts, ...change } });
  }
  function replace(i: number, v: Pair) {
    changeFacts({ points: facts.points.map((p, j) => (i === j ? v : p)) });
  }
  function switchExample(n: number) {
    choose(n);
    remember(null);
    update(examples[n].data);
  }
  const inputs = useRef<HTMLDivElement>(null);
  const nextFocus = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (nextFocus.current) {
      const el = inputs.current?.querySelector<HTMLElement>(nextFocus.current);
      nextFocus.current = null;
      el?.focus();
    }
  }, [input]);
  const answer = proof?.repair;
  const state = proof?.verdict ?? "invalid";
  return (
    <main className={"labGrid " + state}>
      <div className="labIntro">
        <div className="labBar">
          <span className="role">
            <FlaskConical />
            Teacher view
          </span>
          <Select
            name="Try an example"
            value={String(index)}
            change={(v) => switchExample(Number(v))}
          >
            <option disabled value="-1">
              Custom clues
            </option>
            {examples.map(({ name }, i) => (
              <option key={name} value={i}>
                {name}
              </option>
            ))}
          </Select>
        </div>
        <div role="status" aria-atomic="true">
          <h1 tabIndex={-1}>
            {lead} <em>{highlight}</em>
          </h1>
          <p className="finding">{error || proof?.reason}</p>
        </div>
        {proof && proof.conflicts.length > 1 && (
          <details>
            <summary>All {proof.conflicts.length} conflicts</summary>
            {proof.conflicts.map((c, i) => (
              <p key={i}>
                {c.x ? "At x = " + c.x : c.kind} · given {c.given}, expected {c.expected}
              </p>
            ))}
          </details>
        )}
      </div>
      <div className="labIllustration">
        {proof && truth && proof.verdict !== "needs_review" ? (
          <Tracing key={state} proof={proof} />
        ) : (
          <div className="paused">
            <div className="sampleNote" aria-hidden="true">
              <Mascot />
            </div>
            <p>
              {error
                ? "Edit the values to resume the graph."
                : "Check this task before showing a graph."}
            </p>
          </div>
        )}
      </div>
      <div className="labInputs" ref={inputs}>
        <div className="questionPick">
          <strong>Question</strong>
          <Select name="Question" value={task} change={(t) => edit({ ...input, task: t as Task })}>
            <option value="slope">What’s the slope?</option>
            <option value="direction">Does it rise or fall?</option>
            <option value="read">Read point P from the grid</option>
          </Select>
        </div>
        <div className="inputSection">
          <div className="sectionLabel">
            <strong>Teacher’s source</strong>
            <span>Two points · (x, y)</span>
          </div>
          <div className="editors">
            <PointEntry
              name="Source A"
              v={source[0]}
              set={(p) => edit({ ...input, source: [p, source[1]] })}
            />
            <PointEntry
              name="Source B"
              v={source[1]}
              set={(p) => edit({ ...input, source: [source[0], p] })}
            />
          </div>
          {truth && task !== "read" && (
            <div className="sourceMath" role="group" aria-label="Teacher calculation">
              <span>
                Slope = {operand(truth.rise)} ÷ {operand(truth.run)} = <mark>{truth.slope}</mark>
              </span>
              {task === "direction" && <span>{truth.direction}</span>}
            </div>
          )}
        </div>
        <div className="inputSection clues">
          <div className="sectionLabel">
            <strong>
              <Eye />
              Learner’s clues
            </strong>
            <button
              className="plain"
              disabled={facts.points.length >= 8}
              id="addVisible"
              onClick={() => {
                nextFocus.current =
                  '[aria-label="Visible point ' + (facts.points.length + 1) + ' x"]';
                changeFacts({ points: [...facts.points, ["", ""]] });
              }}
            >
              <Plus />
              Add point
            </button>
          </div>
          <div className="editors">
            {facts.points.map((p, i) => (
              <PointEntry
                name={"Visible point " + (i + 1)}
                key={i}
                v={p}
                set={(v) => replace(i, v)}
                remove={() => {
                  nextFocus.current =
                    facts.points.length > 1
                      ? '[aria-label="Visible point ' +
                        Math.min(i + 1, facts.points.length - 1) +
                        ' x"]'
                      : "#addVisible";
                  changeFacts({ points: facts.points.filter((_, j) => i !== j) });
                }}
              />
            ))}
            {facts.points.length === 0 && <span className="noPoint">No points stated</span>}
            <Select
              name="Stated direction"
              value={facts.direction || ""}
              change={(t) => changeFacts({ direction: t ? (t as Trend) : undefined })}
            >
              <option value="">No direction</option>
              <option value="rises">Rises</option>
              <option value="falls">Falls</option>
              <option value="level">Level</option>
            </Select>
            <input
              className="slopeInput"
              aria-label="Stated slope, if given"
              aria-invalid={
                facts.slope && numberIssue(facts.slope, "Stated slope") ? true : undefined
              }
              aria-describedby={
                facts.slope && numberIssue(facts.slope, "Stated slope") ? "valueError" : undefined
              }
              placeholder="Slope clue"
              value={facts.slope ?? ""}
              maxLength={24}
              onChange={(e) => changeFacts({ slope: e.target.value || undefined })}
            />
          </div>
        </div>
        {error && (
          <p id="valueError" className="inlineError">
            {error}
          </p>
        )}
        <div className="labAction">
          {answer && (
            <button
              className="primary"
              onClick={() => {
                nextFocus.current = ".labAction .primary";
                remember(input);
                choose(-1);
                update({ ...input, facts: answer.facts });
              }}
            >
              <CopyCheck />
              {proof?.verdict === "ambiguous" && facts.points.length === 1
                ? "Add the missing point"
                : "Try two verified points"}
            </button>
          )}
          {previous && (
            <button
              className="primary"
              onClick={() => {
                nextFocus.current = ".labAction .primary";
                update(previous);
                remember(null);
              }}
            >
              <Undo2 />
              Undo revision
            </button>
          )}
          {!answer && !previous && proof?.verdict === "sufficient" && (
            <span className="keep">
              <BadgeCheck />
              Keep the original clues
            </span>
          )}
          {!answer && !previous && proof?.verdict !== "sufficient" && (
            <span className="hold">
              <TriangleAlert />
              Revision paused
            </span>
          )}
          <button className="plain" onClick={() => switchExample(0)}>
            <RotateCcw />
            Reset
          </button>
        </div>
        {previous && proof?.verdict === "sufficient" && (
          <p className="revision">
            A straight line passes through{" "}
            {facts.points.map((p) => "(" + p.join(", ") + ")").join(" and ")}.
          </p>
        )}
      </div>
    </main>
  );
}
