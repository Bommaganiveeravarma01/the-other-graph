import { test } from "node:test";
import assert from "node:assert/strict";
import { assess } from "../server/agent.ts";
import { reviewDraft } from "../server/review.ts";
import { respond } from "../server/respond.ts";
import { classify } from "../server/read.ts";
import { initial, sample, learner, requestAgent, transition } from "../src/session.ts";
import worker from "../dist/server/index.js";

const local = (path, opts) => worker.fetch(new Request("https://example.org" + path, opts));
const run = (draft, send = local) => requestAgent(draft, new AbortController(), send);
const move = (s, type, data = {}) => transition(s, { type, ...data });
const finish = async (s) => move(s, "resolve", { ticket: s.ticket, report: await run(s.input) });
const normal = sample();
const broken = (change) => async () => {
  const r = { ...assess(normal), run: "fresh" };
  change(r);
  return Response.json(r);
};

for (const [name, payload, status = 400] of [
  ["missing body", null],
  ["plain array", []],
  ["blank description", { ...normal, description: "   " }],
  ["overlong description", { ...normal, description: "a".repeat(361) }],
  ["blank question", { ...normal, question: "    " }],
  ["non-text question", { ...normal, question: 5 }],
  ["missing coordinate", { ...normal, sourcePoints: [[1], [0, 1]] }],
  [
    "letter instead of number",
    {
      ...normal,
      sourcePoints: [
        ["x", "y"],
        ["0", "1"],
      ],
    },
  ],
  [
    "zero denominator",
    {
      ...normal,
      sourcePoints: [
        ["0", "1"],
        ["2", "9/0"],
      ],
    },
  ],
  [
    "oversized numbers",
    {
      ...normal,
      sourcePoints: [
        ["0", "1"],
        ["1234567", "7"],
      ],
    },
  ],
  ["unknown field", { ...normal, approved: true }],
  ["oversized request", { ...normal, description: "x".repeat(4500) }, 413],
  ["truncated JSON", "{"],
  ["invalid text encoding", new Uint8Array([0xc3, 0x28])],
  ["wrong content type", normal, 415],
]) {
  test("Malformed draft · " + name, async () => {
    const response = await local("/api/agent", {
      method: "POST",
      headers: { "Content-Type": status === 415 ? "text/plain" : "application/json" },
      body:
        typeof payload === "string" || payload instanceof Uint8Array
          ? payload
          : JSON.stringify(payload),
    });
    assert.equal(response.status, status);
    const reply = await response.json();
    assert.deepEqual(Object.keys(reply), ["error"]);
  });
}

for (const [name, send] of [
  [
    "lost connection",
    async () => {
      throw new TypeError("private path");
    },
  ],
  ["rate limit", async () => new Response("Upstream", { status: 429 })],
  ["plain-text outage", async () => new Response("Service down", { status: 503 })],
  ["gateway error", async () => new Response("<html>invalid</html>", { status: 502 })],
  ["empty success", async () => new Response(null, { status: 204 })],
  [
    "invalid JSON",
    async () => new Response("{", { headers: { "Content-Type": "application/json" } }),
  ],
  ["null success", async () => Response.json(null)],
  ["missing report", async () => Response.json({ run: "old", scan: {}, reason: "ok", trace: [] })],
  ["wrong draft", async () => Response.json({ ...assess(sample("10")), run: "other" })],
  ["empty run", broken((r) => (r.run = ""))],
  ["invalid classification", broken((r) => (r.scan.label = "other"))],
  ["changed evidence", broken((r) => r.scan.evidence[0].start++)],
  ["incorrect answer", broken((r) => (r.repair.answer = r.repair.proof.answer = "99"))],
  ["invented repair", broken((r) => (r.repair.description = "The slope is 2."))],
  ["lost witness", broken((r) => r.proof.witnesses.pop())],
  ["incorrect approval", broken((r) => (r.teacherAction = "keep_original"))],
  ["damaged trace", broken((r) => (r.trace[0].detail = {}))],
]) {
  test("Recovery · " + name, async () => {
    let s = move(initial(normal), "run");
    await assert.rejects(run(s.input, send), (error) => {
      assert.match(error.message, /draft is unchanged/i);
      assert.doesNotMatch(error.message, /private path|unexpected token|cannot read|upstream/i);
      s = move(s, "fail", { ticket: s.ticket, error: error.message });
      return true;
    });
    assert.equal(s.input, normal);
    assert.equal(s.stage, "failed");
    assert.equal(learner(move(s, "approve")), undefined);
    assert.ok(!s.report && !s.approved);
    const retry = await finish(move(s, "run"));
    assert.equal(retry.report.repair.answer, "2");
    assert.ok(!retry.approved);
  });
}

for (const failAt of [1, 2])
  test("Model unavailable on reading " + failAt + " · keep edit, Retry and Undo", async () => {
    const result = await finish(move(initial(), "run"));
    const review = move(result, "review");
    const edit = move(review, "replace", { input: sample("10") });
    let reads = 0;
    const failure = respond(edit.input, (data) =>
      reviewDraft(data, (text) => {
        if (++reads === failAt) throw new Error("internal details");
        return classify(text);
      }),
    );
    assert.equal(reads, failAt);
    assert.equal(failure.status, 503);
    assert.deepEqual(Object.keys(failure.body), ["error"]);
    assert.ok(!failure.body.error.includes("internal"));
    await assert.rejects(
      run(edit.input, async () => Response.json(failure.body, { status: failure.status })),
      /service is unavailable/,
    );
    const failed = move(edit, "fail", { ticket: edit.ticket, error: "unavailable" });
    assert.ok(!failed.pendingClues && !failed.report && !failed.approved);
    assert.equal(failed.input.sourcePoints[1][1], "10");
    const retry = await finish(move(failed, "run"));
    assert.equal(retry.stage, "review");
    assert.equal(retry.report.repair.answer, "3");
    assert.ok(!learner(retry));
    const undo = await finish(move(retry, "undo"));
    assert.equal(undo.report.repair.answer, "2");
  });

test("Out-of-order replies and errors cannot replace a newer approved review", async () => {
  const first = move(initial(), "run");
  const second = move(first, "replace", { input: sample("10") });
  const approved = move(move(await finish(second), "review"), "approve");
  assert.equal(move(approved, "fail", { ticket: first.ticket, error: "late error" }), approved);
  assert.equal(
    move(approved, "resolve", { ticket: first.ticket, report: await run(first.input) }),
    approved,
  );
  assert.match(learner(approved).description, /3, 10/);
});
test("Cancelled transport that still returns a valid result cannot be used", async () => {
  const ctrl = new AbortController();
  await assert.rejects(
    requestAgent(normal, ctrl, async () => {
      ctrl.abort();
      return Response.json({ ...assess(normal), run: "late" });
    }),
    /draft is unchanged/i,
  );
});
