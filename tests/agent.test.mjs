import { test } from "node:test";
import assert from "node:assert/strict";
import plan from "./acceptance.json" with { type: "json" };
import worker from "../dist/server/index.js";
import { initial, transition, requestAgent, learner } from "../src/session.ts";
import { valueAt, delta } from "../server/proof.ts";

const origin = process.env.AGENT_URL || "https://example.org";
const send = (path, opts) => {
  const request = new Request(new URL(path, origin), opts);
  return process.env.AGENT_URL ? fetch(request) : worker.fetch(request);
};
const move = (s, type, other = {}) => transition(s, { type, ...other });
async function finish(s, transport = send) {
  assert.equal(s.stage, "checking");
  const report = await requestAgent(s.input, new AbortController(), transport);
  return move(s, "resolve", { ticket: s.ticket, report });
}
const run = (input) => finish(move(initial(input), "run"));
function compare(s, c) {
  const r = s.report,
    e = c.expected;
  assert.equal(s.stage, "report");
  assert.equal(r.verdict, e.verdict);
  assert.equal(r.teacherAction, e.teacherAction);
  assert.ok(r.run);
  assert.ok(r.trace.length > 1);
  assert.ok(!r.proof?.repair, "No unverified suggestion in the response");
  for (const span of r.scan.evidence)
    assert.equal(c.input.description.slice(span.start, span.start + span.text.length), span.text);
  if (e.witnessLines) {
    assert.deepEqual(
      r.proof.witnesses,
      e.witnessLines.map((w) => ({ ...w, intercept: String(w.intercept) })),
    );
    assert.deepEqual(
      r.proof.witnesses.map((w) => valueAt(w, "3")),
      ["7", "10"],
    );
    const alternate = r.proof.witnesses.find((w) => w.slope !== r.repair.answer);
    assert.equal(
      delta(valueAt(alternate, "3"), String(c.input.sourcePoints[1][1])).replace("-", ""),
      "3",
    );
  }
  if (e.answerClue) assert.ok(r.scan.evidence.some((i) => i.text === e.answerClue));
  if (e.conflict)
    assert.deepEqual(r.proof.conflicts, [{ kind: "point", x: "3", given: "8", expected: "7" }]);
  if (e.slope) assert.equal(r.proof.answer, e.slope);
  if (c.id === "05") {
    assert.equal(r.proof.uniquePoints, 1);
    assert.equal(r.proof.repeats, 1);
  }
  if (c.id === "09") {
    assert.equal(r.proof, undefined);
    assert.match(r.reason, /grid/);
    assert.ok(!JSON.stringify(r).includes("(3, 7)"));
  }
  if (e.repair) {
    assert.equal(move(s, "approve").stage, "report");
    assert.equal(r.repair.description, e.repair.description);
    assert.equal(r.repair.proof.verdict, "sufficient");
    assert.equal(r.repair.answer, e.repair.slope || e.repair.direction);
    assert.equal(r.repair.scan.label, "points");
    assert.equal(r.repair.scan.evidence.length, 2);
    assert.ok(r.trace.some((t) => t.tool === "Read the edit again"));
    s = move(s, "review");
  } else assert.ok(!r.repair);
  const approved = move(s, "approve");
  if (e.repair || e.verdict === "sufficient") {
    assert.equal(approved.stage, "preview");
    assert.deepEqual(learner(approved), {
      question: c.input.question,
      description: e.repair?.description ?? c.input.description,
    });
    assert.equal(learner(approved, false).description, c.input.description);
    assert.equal(learner(move(approved, "revoke")), undefined);
  } else {
    assert.equal(approved.stage, "report");
    assert.equal(learner(approved), undefined);
  }
  return approved;
}
const original = plan.cases[0];
for (const c of plan.cases.slice(0, 9))
  test("Agent " + c.id + " · " + c.title, async () => {
    let start = move(initial(c.input), "run");
    if (c.setup?.previousCase) {
      const previous = compare(await run(original.input), original);
      start = move(previous, "replace", { input: c.input });
      assert.ok(!start.approved && !start.report && !learner(start));
      assert.equal(move(start, "approve").stage, "checking");
      const fresh = await finish(start);
      assert.notEqual(fresh.report.run, previous.report.run);
      assert.deepEqual(fresh.report.proof.witnesses, previous.report.proof.witnesses);
      const approved = compare(fresh, c);
      const restored = move(approved, "undo");
      assert.deepEqual(restored.input, original.input);
      assert.equal(restored.approved, undefined);
      compare(await finish(restored), original);
      return;
    }
    compare(await finish(start), c);
  });
test("Agent 10 · actual deadline, draft retention, retry and late response", async () => {
  const c = plan.cases[9];
  let s = move(initial(c.input), "run");
  const oldTicket = s.ticket;
  let deliver, late;
  const controller = new AbortController();
  const delayed = async (path, opts) => {
    // Delay the first request before the real Worker runs. A late response may still arrive even
    // if cancellation was ignored by an upstream service. No setup flags on wire.
    deliver = (async () => {
      await new Promise((resolve) => setTimeout(resolve, c.setup.delayMs));
      const response = await send(path, { ...opts, signal: undefined });
      late = await response.clone().json();
      return response;
    })();
    return deliver;
  };
  try {
    await requestAgent(s.input, controller, delayed);
    assert.fail("Should time out");
  } catch (error) {
    assert.match(error.message, /five seconds/);
    s = move(s, "fail", { ticket: s.ticket, error: error.message });
  }
  assert.equal(controller.signal.aborted, true);
  assert.equal(s.stage, "failed");
  assert.deepEqual(s.input, c.input);
  assert.deepEqual(s.failure, {
    verdict: c.expected.verdict,
    teacherAction: c.expected.teacherAction,
    repair: c.expected.repair,
  });
  assert.ok(!s.report && !s.approved);
  assert.equal(move(s, "approve").stage, "failed");
  const recovered = await finish(move(s, "run"));
  const approved = compare(recovered, original);
  await deliver;
  assert.ok(late?.run);
  assert.notEqual(late.run, approved.report.run);
  assert.equal(move(approved, "resolve", { ticket: oldTicket, report: late }), approved);
});
test("Agent · no stale approval after editing question, wording or source", async () => {
  const approved = compare(await run(original.input), original);
  for (const changes of [
    { question: "Direction" },
    { description: "The slope is 2." },
    {
      sourcePoints: [
        [0, 1],
        [3, 10],
      ],
    },
  ]) {
    const edited = move(approved, "edit", { input: { ...original.input, ...changes } });
    assert.equal(edited.stage, "edit");
    assert.ok(!edited.report && !edited.approved && !learner(edited));
    assert.equal(
      move(edited, "resolve", { ticket: approved.ticket, report: approved.report }),
      edited,
    );
  }
});
test("Agent · fresh language, mixed constraints and fail-closed scope", async () => {
  const cases = [
    ["A straight line crosses the y-axis at 1.", "ambiguous"],
    ["A straight line rises and crosses the y-axis at (0, 1).", "ambiguous"],
    ["A straight line crosses the horizontal axis at -1/2.", "ambiguous"],
    ["A line falls from left to right.", "contradiction"],
    ["A line has a gradient of two.", "answer_revealed"],
    ["A straight line goes through (-1/2, 0) and (2.5, 6).", "sufficient"],
    ["The line passes through the origin.", "contradiction"],
    ["The line rises through (0, 1) and (3, 7) and (4, 8).", "contradiction"],
    ["The slope is 2 and it goes through (3, 8).", "contradiction"],
    ["A straight line never rises.", "needs_review"],
    ["The line rises then falls.", "needs_review"],
    ["A parabola passes through (0, 1) and (3, 7).", "needs_review"],
    ["A line rises by two.", "needs_review"],
    ["A line rises 8 units for every 4 units.", "needs_review"],
    ["The slope is 2x.", "needs_review"],
    ["A straight line passes through (0, 1) and (3, 7/0).", "needs_review"],
  ];
  for (const [description, outcome] of cases) {
    const s = await run({ ...original.input, description });
    assert.equal(s.report.verdict, outcome, description);
  }
  const unfamiliar = await run({ ...original.input, question: "What is the area?" });
  assert.equal(unfamiliar.report.verdict, "needs_review");
});
test("Agent · reject injected setup, facts, answers and invalid sources", async () => {
  for (const extra of [
    { setup: {} },
    { facts: {} },
    { expected: {} },
    {
      sourcePoints: [
        [1, "1/0"],
        [0, 0],
      ],
    },
    { sourcePoints: [] },
    { question: "" },
  ]) {
    const res = await send("/api/agent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...original.input, ...extra }),
    });
    assert.equal(res.status, 400);
  }
});
