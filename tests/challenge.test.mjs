import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import cases from "./challenges.json" with { type: "json" };
import worker from "../dist/server/index.js";
import {
  initial,
  sample,
  transition,
  learner,
  questions,
  requestAgent,
  presets,
} from "../src/session.ts";
import { editableEndpoint, ruler } from "../src/ruler.ts";
import { valueAt } from "../server/proof.ts";

const origin = process.env.AGENT_URL || "https://example.org";
const send = (path, opts) => {
  const req = new Request(new URL(path, origin), opts);
  return process.env.AGENT_URL ? fetch(req) : worker.fetch(req);
};
const run = (input, transport = send) => requestAgent(input, new AbortController(), transport);
const move = (s, type, data = {}) => transition(s, { type, ...data });
const finish = (s, report) => move(s, "resolve", { ticket: s.ticket, report });
const make = (description, source, task) => ({
  ...sample(),
  description,
  question: questions[task === "direction" ? 1 : 0],
  ...(source ? { sourcePoints: [source.slice(0, 2), source.slice(2)] } : {}),
});
const all = [...cases.diagnostic, ...cases.reserve];
test("All challenge descriptions are distinct from earlier examples and training", () => {
  const squash = (s) =>
    s
      .toLowerCase()
      .normalize("NFKC")
      .replace(/[^a-z0-9]/g, "");
  const prior = [
    "../scripts/training.json",
    "acceptance.json",
    "unseen.json",
    "agent.test.mjs",
    "worker.test.mjs",
  ].map((p) => squash(readFileSync(new URL(p, import.meta.url), "utf8")));
  assert.equal(new Set(all.map((c) => squash(c[1]))).size, all.length);
  for (const [id, s] of all)
    assert.ok(
      prior.every((t) => !t.includes(squash(s))),
      id,
    );
});
for (const [id, description, expected, answer, coordinates, task] of all) {
  test(id + " · " + expected + " · " + description, async () => {
    const input = make(description, coordinates, task);
    const reply = await run(input);
    assert.equal(reply.verdict, expected, reply.reason);
    assert.equal(reply.repair?.answer ?? reply.proof?.answer ?? null, answer);
    let cursor = 0;
    for (const clue of reply.scan.evidence) {
      assert.ok(clue.start >= cursor);
      assert.equal(input.description.slice(clue.start, clue.start + clue.text.length), clue.text);
      cursor = clue.start + clue.text.length;
    }
    let s = finish(move(initial(input), "run"), reply);
    if (expected === "needs_review" || expected === "contradiction") {
      assert.equal(reply.repair, undefined);
      assert.equal(learner(move(move(s, "review"), "approve")), undefined);
      assert.equal(
        reply.teacherAction,
        expected === "needs_review" ? "review_task" : "confirm_source",
      );
      return;
    }
    if (expected === "ambiguous") {
      assert.equal(reply.proof.witnesses.length, 2);
      assert.notEqual(reply.proof.witnesses[0].slope, reply.proof.witnesses[1].slope);
      for (const line of reply.proof.witnesses)
        for (const [x, y] of reply.proof.visible) assert.equal(valueAt(line, x), y);
    }
    if (expected !== "sufficient") {
      assert.equal(move(s, "approve"), s);
      assert.equal(reply.repair.proof.verdict, "sufficient");
      assert.equal(reply.repair.scan.facts.points.length, 2);
      assert.equal(reply.repair.proof.answer, answer);
      s = move(s, "review");
    } else assert.equal(reply.repair, undefined);
    const approved = move(s, "approve");
    assert.deepEqual(learner(approved), {
      question: input.question,
      description: reply.repair?.description ?? description,
    });
    assert.deepEqual(learner(approved, false), { question: input.question, description });
    assert.equal(learner(move(approved, "revoke")), undefined);
  });
}

test("Fresh clauses, axis labels and directions do not hide contradictory or uncertain evidence", async () => {
  for (const [description, verdict] of [
    ["A line contains (1,3) and (4,9). It also contains (2,6).", "contradiction"],
    ["A line crosses the y-axis at x = 1.", "needs_review"],
    ["The line has slope2.", "needs_review"],
    ["The line rises as x decreases.", "needs_review"],
    ["The line goes down as x increases.", "contradiction"],
    ["A line passes through (0,1) as x increases.", "needs_review"],
    ["The line rises as x increases, but it might fall after (1, 3).", "needs_review"],
    ["The straight line passes through (0, 1) and (3, 7). Its slope is -2.", "contradiction"],
    ["The line falls through (3,8), the y-axis at 1, and the origin.", "contradiction"],
  ])
    assert.equal((await run(make(description))).verdict, verdict, description);
});

test("Generated variations on reversed points, signs, extra clues and both question types", async () => {
  let n = 0;
  for (const m of [-4, -1, 1, 3])
    for (const b of [-7, 0, 4]) {
      const src = ["2", String(b + 2 * m), "-1", String(b - m)];
      const pair = "(" + src[2] + ", " + src[3] + ") and (" + src[0] + ", " + src[1] + ")";
      for (const [desc, expected, answer, task] of [
        ["A straight line passes through " + pair + ".", "sufficient", String(m)],
        [
          "The straight line passes through " + pair + ".",
          "sufficient",
          m < 0 ? "falls" : "rises",
          "direction",
        ],
        [
          "The line goes through " + pair + ". It also contains (0, " + (b + 1) + ").",
          "contradiction",
          null,
        ],
        ["The gradient is " + m + ".", "answer_revealed", String(m)],
        ["The straight line crosses the y-axis at y = " + b + ".", "ambiguous", String(m)],
        ["A line might go through " + pair + ".", "needs_review", null],
      ]) {
        // These 72 variations stay local even during public regression runs.
        const r = await run(make(desc, src, task), (url, opts) =>
          worker.fetch(new Request("https://example.org" + url, opts)),
        );
        assert.equal(r.verdict, expected, desc);
        assert.equal(r.repair?.answer ?? r.proof?.answer ?? null, answer);
        n++;
      }
    }
  assert.equal(n, 72);
});
test("The missing endpoint can be A, including a reversed, falling graph", async () => {
  const input = presets.find((p) => p.name === "Falling line").draft;
  const original = await run(input),
    choice = editableEndpoint(original.proof);
  assert.deepEqual(choice, { index: 0, x: "-1", y: "5", heights: ["5", "8"] });
  const other = structuredClone(input);
  other.sourcePoints[choice.index][1] = choice.heights[1];
  const alternate = await run(other);
  assert.equal(alternate.repair.answer, "-3");
  assert.deepEqual(alternate.proof.witnesses, original.proof.witnesses);
  assert.equal(ruler(alternate.proof, true).target[1], "8");
  assert.equal(editableEndpoint((await run(sample("5"))).proof), undefined);
});
test("Conflict marks have exact positions even off the ruler grid or at repeated x", async () => {
  const reply = await run(make("A line goes through (1/5, 3), (1/5, 2) and (2, 4)."));
  const g = ruler(reply.proof);
  assert.equal(g.marks.length, 2);
  assert.equal(g.at(g.marks[0]).x, "1/5");
  assert.deepEqual(g.at(g.marks[0]).mismatches, [
    { given: "3", miss: "8/5" },
    { given: "2", miss: "3/5" },
  ]);
  assert.equal(g.at(g.marks[1]).mismatches[0].miss, "1");
});
