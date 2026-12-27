import { useState, useMemo, type Dispatch } from "react";
import { editableEndpoint } from "./ruler";
import type { Completed, Draft } from "../server/agent";
import type { Proof } from "../server/proof";
import { verify, delta, valueAt } from "../server/proof";
import { PointEntry, Select, numberIssue } from "./ProofLab";
import { Tracing } from "./Tracing";
import { Notebook } from "./Notebook";
import { questions, presets, pointLabel } from "./session";
import type { Session, Event } from "./session";
import {
  BadgeCheck,
  Check,
  CircleAlert,
  Eye,
  FilePenLine,
  FlaskConical,
  LoaderCircle,
  PencilLine,
  RotateCcw,
  ScanText,
  Undo2,
} from "lucide-react";

export const offline = location.protocol === "file:";
type Props = { s: Session; act: Dispatch<Event>; still: boolean };
function Cover({ still }: { still: boolean }) {
  return <Notebook still={still} />;
}
function Example({ input, act }: { input: Draft; act: Dispatch<Event> }) {
  const match = presets.findIndex(
    (p) =>
      p.draft.question === input.question &&
      p.draft.description === input.description &&
      JSON.stringify(p.draft.sourcePoints) === JSON.stringify(input.sourcePoints),
  );
  return (
    <Select
      name="Try an example"
      value={String(match)}
      change={(i) => act({ type: "edit", input: presets[Number(i)].draft })}
    >
      <option value="-1" disabled>
        Custom wording
      </option>
      {presets.map(({ name }, i) => (
        <option key={name} value={String(i)}>
          {name}
        </option>
      ))}
    </Select>
  );
}
export function Editor({ s, act, still }: Props) {
  const { input, stage } = s;
  const set = (d: Partial<Draft>) => act({ type: "edit", input: { ...input, ...d } });
  const inputError = input.sourcePoints
    .flatMap((p, i) =>
      p.map((v, j) => numberIssue(v, "Source " + (i ? "B" : "A") + " " + (j ? "y" : "x"))),
    )
    .find(Boolean);
  const short = input.description.trim().length < 3;
  const long = input.description.length > 360;
  const waiting = stage === "checking",
    failed = stage === "failed";
  return (
    <main className="agentEdit">
      <div className="editorCopy">
        <div className="labBar">
          <span className="role">
            <ScanText />
            Teacher view
          </span>
          <Example input={input} act={act} />
        </div>
        <h1 tabIndex={-1}>
          Test the <em>wording.</em>
        </h1>
        <label className="field">
          Question
          <span className="select">
            <select value={input.question} onChange={(e) => set({ question: e.target.value })}>
              {questions.map((q, i) => (
                <option key={q} value={q}>
                  {["What’s the slope?", "Does it rise or fall?", "Read point P from the grid"][i]}
                </option>
              ))}
            </select>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth={2} fill="none" />
            </svg>
          </span>
        </label>
        <label className="field">
          <span className="between">
            Learner’s description <small>{input.description.length} / 360</small>
          </span>
          <textarea
            rows={3}
            aria-label="Learner’s description"
            aria-invalid={short || long || undefined}
            aria-describedby={short || long ? "shortInput" : undefined}
            value={input.description}
            onChange={(e) => set({ description: e.target.value })}
          />
        </label>
        {(short || long) && (
          <p id="shortInput" role="status" className="inlineError">
            {short
              ? "Enter at least three characters."
              : "Keep the full description within 360 characters. No text has been removed."}
          </p>
        )}
        <div className="sectionLabel">
          <strong>Teacher’s source</strong>
          <span>Two points · (x, y)</span>
        </div>
        <div className="editors">
          {input.sourcePoints.map((p, i) => (
            <PointEntry
              key={i}
              name={"Source " + (i ? "B" : "A")}
              v={p}
              set={(v) =>
                set({ sourcePoints: i ? [input.sourcePoints[0], v] : [v, input.sourcePoints[1]] })
              }
            />
          ))}
        </div>
        {inputError && (
          <p id="valueError" role="status" className="inlineError">
            {inputError}
          </p>
        )}
        <div className="privacy">The reader sees only the words. Use invented examples.</div>
        {failed && (
          <div role="alert" className="fault">
            <CircleAlert />
            {s.error}
          </div>
        )}
        <div className="actions">
          <button
            className="primary"
            disabled={waiting || short || long || !!inputError}
            onClick={() => act({ type: "run" })}
          >
            {waiting ? <LoaderCircle className="spinner" /> : failed ? <RotateCcw /> : <ScanText />}
            {waiting ? "Checking…" : failed ? "Retry" : "Check description"}
          </button>
          {s.previous && (
            <button className="plain" onClick={() => act({ type: "undo" })}>
              <Undo2 />
              Undo
            </button>
          )}
        </div>
        <div className="sr" role="status">
          {waiting ? "Reading the description and checking the source." : ""}
        </div>
      </div>
      <Cover still={still} />
    </main>
  );
}
function Evidence({
  input,
  report,
  active,
}: {
  input: Draft;
  report: Completed;
  active: string[];
}) {
  const text = input.description.trim();
  const spans = report.scan.evidence;
  let last = 0;
  return (
    <div className="originalWords">
      <strong>{input.question}</strong>
      <p>
        {spans.map((item, i) => {
          const before = text.slice(last, item.start);
          last = item.start + item.text.length;
          const clue = report.verdict === "answer_revealed" && item.kind === report.task;
          return (
            <span key={i}>
              {before}
              <mark className={active.includes(item.fact) ? "mismatch" : clue ? "direct" : "found"}>
                {item.text}
              </mark>
            </span>
          );
        })}
        {text.slice(last)}
      </p>
    </div>
  );
}
function Trace({ r }: { r: Completed }) {
  return (
    <details className="audit">
      <summary>
        <ScanText />
        How the agent checked this <span className="run">{offline ? "Local" : "Live"}</span>
      </summary>
      <div className="steps">
        {r.trace.map((item, i) => (
          <div key={i}>
            <strong>{item.tool}</strong>
            <span>{item.detail}</span>
          </div>
        ))}
      </div>
      {r.proof?.source && r.proof.witnesses.length === 2 && (
        <table className="heights">
          <caption>Heights at the source x-values</caption>
          <thead>
            <tr>
              <th scope="col">Line</th>
              {r.proof.source.points.map(([x]) => (
                <th key={x} scope="col">
                  x = {x}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {r.proof.witnesses.map((l, i) => (
              <tr key={i}>
                <th scope="row">{i + 1}</th>
                {r.proof!.source!.points.map(([x]) => (
                  <td key={x}>{valueAt(l, x)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <small>
        {r.scan.model} · {offline ? "Offline run" : "Run"} {r.run.slice(0, 8)}
      </small>
    </details>
  );
}
function Calculation({ proof }: { proof: Proof }) {
  const line = proof.source!;
  const op = (n: string) => (n.includes("/") || n.startsWith("-") ? "(" + n + ")" : n);
  return (
    <div className="math">
      <BadgeCheck />
      <span>
        Slope = {op(line.rise)} ÷ {op(line.run)} = <mark>{line.slope}</mark>
        {proof.answer && ["rises", "falls"].includes(proof.answer) ? " · " + proof.answer : ""}
      </span>
    </div>
  );
}
function Miss({ r }: { r: Completed }) {
  const source = r.proof?.source,
    lines = r.proof?.witnesses;
  if (!source || !lines?.length) return null;
  const [x, y] = r.repair!.proof.visible[1];
  const distances = lines.map((l) => delta(valueAt(l, x), y).replace("-", ""));
  if (!distances.includes("0"))
    return (
      <p className="miss">
        Neither example matches the confirmed source. Both fit the original clues.
      </p>
    );
  const i = distances.findIndex((n) => n !== "0");
  if (i < 0) return null;
  return (
    <p className="miss">
      At x = {x}, line {i + 1} misses by{" "}
      <b>
        {distances[i]} {distances[i] === "1" ? "unit" : "units"}
      </b>
      .
    </p>
  );
}
function heading(r: Completed, review: boolean) {
  if (review)
    return r.verdict === "answer_revealed"
      ? ["Let them", "solve it."]
      : r.proof?.uniquePoints === 0
        ? ["Two points", "settle it."]
        : ["One point", "settles it."];
  switch (r.verdict) {
    case "ambiguous":
      return r.task === "direction" ? ["Both directions", "fit."] : ["Both slopes", "fit."];
    case "sufficient":
      return ["The clues", "work."];
    case "contradiction":
      return ["The clues", "disagree."];
    case "answer_revealed":
      return ["The answer", "is given."];
    default:
      return ["Teacher", "review."];
  }
}
export function Review({ s, act, still }: Props) {
  const { input, report, stage } = s;
  const r = report!,
    pending = !!s.pendingClues,
    review = stage === "review" || pending,
    source = input.sourcePoints;
  const [first, last] = pending ? ["One point", "settles it."] : heading(r, review);
  // Only the already extracted clues travel across a source edit. Recompute
  // geometry immediately, then wait for the server to verify learner text.
  const proof = s.pendingClues ? verify({ task: "slope", source, facts: s.pendingClues }) : r.proof;
  const quick = useMemo(
    () => (pending || r.task === "slope" ? editableEndpoint(proof) : undefined),
    [pending, r, proof],
  );
  const [inspection, inspect] = useState<string>();
  const conflicts = proof?.conflicts.filter((c) => c.kind === "point") ?? [];
  const selected = conflicts.filter((c) => c.x === inspection);
  const active = selected.map((c) => "(" + c.x + ", " + c.given + ")");
  const finding =
    conflicts.length > 1
      ? selected.length === 1
        ? "At x = " +
          selected[0].x +
          ", the description gives " +
          selected[0].given +
          " but the source gives " +
          selected[0].expected +
          ". Check the marked point."
        : conflicts.length + " points disagree with the source. Use the ruler to inspect the marks."
      : r?.reason;
  const change = (y: string) => {
    if (!quick || pending || y === quick.y || !quick.heights.includes(y)) return;
    const next = structuredClone(input);
    next.sourcePoints[quick.index][1] = y;
    act({ type: "replace", input: next });
  };
  const intro = s.choice
    ? s.choice === "Can’t tell"
      ? "You spotted the gap. "
      : "A slope of " + s.choice + " works. "
    : "";
  const showChart = proof?.source && (pending || r.verdict !== "needs_review");
  const edit = (
    <button className="plain editWords" onClick={() => act({ type: "modify" })}>
      <FilePenLine />
      Edit inputs
    </button>
  );
  return (
    <main
      className={"agentGrid " + (pending ? "ambiguous" : r.verdict) + (review ? " repairing" : "")}
    >
      <div className="labIntro">
        <div className="labBar">
          <span className="role">
            {review ? <PencilLine /> : <Eye />}Teacher view · {review ? "Review" : "Evidence"}
          </span>
          {edit}
        </div>
        <div role="status" aria-atomic="true">
          <h1 tabIndex={-1}>
            {first} <em>{last}</em>
          </h1>
          <p className="finding">
            {review
              ? quick
                ? "Tap a point on the overlay or choose a height below."
                : r.verdict === "answer_revealed"
                  ? "Give two points so the learner can work out the answer."
                  : "The two points determine one answer."
              : intro + finding}
          </p>
        </div>
      </div>
      {showChart ? (
        <div className="labIllustration">
          <Tracing
            proof={proof!}
            spread={!review}
            pin={review}
            onInspect={conflicts.length ? inspect : undefined}
            choose={quick && review && !pending ? change : undefined}
          />
        </div>
      ) : (
        <Cover still={still} />
      )}
      <div className="labInputs">
        {review && (pending || r.repair) ? (
          <>
            {quick && (
              <fieldset>
                <legend className="sr">Choose the missing point on the teacher’s graph</legend>
                {quick.heights.map((y) => (
                  <label key={y} className="coord">
                    <input
                      type="radio"
                      name="height"
                      checked={quick.y === y}
                      aria-disabled={pending || undefined}
                      onChange={() => change(y)}
                    />
                    <span>
                      ({quick.x}, {y})
                    </span>
                  </label>
                ))}
                <button
                  className="plain"
                  disabled={pending || !s.previous}
                  onClick={() => act({ type: "undo" })}
                >
                  <Undo2 />
                  Undo
                </button>
              </fieldset>
            )}
            <Calculation proof={pending ? proof! : r.repair!.proof} />
            <div role="status" aria-atomic="true" className="sr">
              {pending
                ? "Checking the new point."
                : "Verified point " +
                  pointLabel(r.repair!.proof.visible[1]) +
                  ". Slope " +
                  r.repair!.proof.source?.slope +
                  "."}
            </div>
            {pending ? (
              <div className="rechecking">Verifying the new wording…</div>
            ) : (
              <>
                <section className="suggestion revisedWords">
                  <h2>Proposed learner text</h2>
                  <p>{r.repair!.description}</p>
                  <div className="checked">
                    <BadgeCheck />
                    Read again · one verified answer
                  </div>
                </section>
                <Miss r={r} />
              </>
            )}
          </>
        ) : (
          <>
            <Evidence input={input} report={r} active={active} />
            {proof?.source && r.verdict !== "needs_review" && (
              <div className="sourceSummary">
                Source <strong>{source.map(pointLabel).join(" and ")}</strong>
              </div>
            )}
            {r.verdict === "sufficient" && proof && <Calculation proof={proof} />}
            {proof && proof.conflicts.length > 1 && (
              <details className="audit">
                <summary>All conflicts ({proof.conflicts.length})</summary>
                {proof.conflicts.map((c, i) => (
                  <p key={i}>
                    {c.kind === "point" ? "At x = " + c.x : c.kind} · given {c.given}, expected{" "}
                    {c.expected}
                  </p>
                ))}
              </details>
            )}
          </>
        )}
        {!pending && <Trace r={r} />}
        <div className="actions">
          {pending ? (
            <button className="primary" disabled>
              Checking…
            </button>
          ) : review ? (
            <>
              <button className="primary" onClick={() => act({ type: "approve" })}>
                <Check />
                Approve &amp; preview
              </button>
              <button className="plain" onClick={() => act({ type: "report" })}>
                Compare again
              </button>
            </>
          ) : r.repair ? (
            <button className="primary" onClick={() => act({ type: "review" })}>
              <PencilLine />
              {quick ? "Add a second point" : "Review correction"}
            </button>
          ) : r.teacherAction === "keep_original" ? (
            <button className="primary" onClick={() => act({ type: "approve" })}>
              <Check />
              Keep &amp; preview
            </button>
          ) : (
            <button className="primary" onClick={() => act({ type: "modify" })}>
              <FilePenLine />
              {r.verdict === "contradiction" ? "Check the source" : "Review inputs"}
            </button>
          )}
          {!review && s.previous && (
            <button className="plain" onClick={() => act({ type: "undo" })}>
              <Undo2 />
              Undo
            </button>
          )}
          {!review && showChart && (
            <a className="proofLink" href="#proof">
              <FlaskConical />
              Inspect clues
            </a>
          )}
        </div>
      </div>
    </main>
  );
}
export function Waiting({ s }: { s: Session }) {
  return (
    <main className="checkingDraft">
      <div className="flipNotes" aria-hidden="true">
        <i />
        <i />
      </div>
      <div role="status" aria-atomic="true">
        <h1 tabIndex={-1}>
          {s.returnReview ? "Rechecking the point and wording…" : "Checking the learner’s clues…"}
        </h1>
      </div>
    </main>
  );
}
