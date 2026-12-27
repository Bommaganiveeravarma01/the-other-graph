import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../dist/server/index.js";
import { verify, valueAt } from "../server/proof.ts";
import { requestReading } from "../src/modelRequest.mjs";
import plan from "./acceptance.json" with { type: "json" };
const a = ["0", "1"],
  b = ["3", "7"],
  origin = "https://example.org";
const rising = { points: [a], direction: "rises" };
const make = (facts = rising, source = [a, b], task = "slope") => ({ facts, source, task });
const send = (data) =>
  worker.fetch(
    new Request(origin + "/api/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),
  );
const call = async (data) => {
  const res = await send(data);
  assert.equal(res.status, 200);
  const proof = await res.json();
  assert.deepEqual(proof, JSON.parse(JSON.stringify(verify(data))));
  return proof;
};
// Explicit transcription of facts tests the verifier separately from NLP.
const clues = [
  rising,
  { points: [], slope: "2" },
  { points: [a, b] },
  { points: [a, ["3", "8"]] },
  { points: [a, a] },
  rising,
  rising,
  { points: [a, ["4", "3"]] },
  { points: [], direction: "rises" },
];
for (const [idx, c] of plan.cases.slice(0, 9).entries())
  test(c.id + " " + c.title, async () => {
    const { input, expected: e } = c;
    const problem = make(
      clues[idx],
      input.sourcePoints.map((p) => p.map(String)),
      idx === 5 ? "direction" : idx === 8 ? "read" : "slope",
    );
    const v = await call(problem);
    assert.equal(v.verdict, e.verdict);
    assert.equal(v.teacherAction, e.teacherAction);
    if (e.witnessLines)
      assert.deepEqual(
        v.witnesses,
        e.witnessLines.map((w) => ({ slope: w.slope, intercept: String(w.intercept) })),
      );
    if (e.slope) assert.equal(v.answer, e.slope);
    if (e.conflict)
      assert.deepEqual(v.conflicts, [{ kind: "point", x: "3", given: "8", expected: "7" }]);
    if (e.repair) {
      assert.equal(v.repair.description, e.repair.description);
      const fixed = await call({ ...problem, facts: v.repair.facts });
      assert.equal(fixed.verdict, e.repair.verdict);
      assert.equal(fixed.answer, e.repair.direction || e.repair.slope);
      assert.ok(!fixed.repair);
    } else assert.ok(!v.repair);
    if (c.id === "05") assert.equal(v.repeats, 1);
    if (c.id === "07") {
      const before = await call(make());
      assert.deepEqual(before.witnesses, v.witnesses);
      assert.equal(valueAt(v.witnesses[0], "3"), "7");
      assert.equal(valueAt(v.witnesses[1], "3"), "10");
      assert.equal(
        (await call({ ...problem, facts: before.repair.facts })).verdict,
        "contradiction",
      );
    }
  });
test("10 Actual five-second deadline, ignored late result and successful retry", async () => {
  const c = plan.cases.at(-1);
  let delivered = false;
  const transport = async (url, params) => worker.fetch(new Request(origin + url, params));
  const ac = new AbortController();
  const first = requestReading(c.input.description, "slope", ac, async () => {
    await new Promise((r) => setTimeout(r, c.setup.delayMs));
    delivered = true;
    return Response.json({ label: "stale" });
  });
  await assert.rejects(first, /timed out/);
  assert.equal(ac.signal.aborted, true);
  assert.equal(delivered, false);
  const retry = await requestReading(
    c.input.description,
    "slope",
    new AbortController(),
    transport,
  );
  assert.equal(retry.label, "partial");
  assert.equal((await call(make())).verdict, "ambiguous");
  await new Promise((r) => setTimeout(r, c.setup.delayMs - c.setup.timeoutMs + 125));
  assert.ok(delivered);
  await assert.rejects(first, /timed out/);
  assert.equal(retry.label, "partial");
});
test("Two possible directions require opposite signs", async () => {
  const v = await call(
    make(
      { points: [["2", "-1"]] },
      [
        ["2", "-1"],
        ["3", "0"],
      ],
      "direction",
    ),
  );
  assert.equal(v.verdict, "ambiguous");
  assert.deepEqual(
    v.witnesses.map((w) => valueAt(w, "2")),
    ["-1", "-1"],
  );
  assert.equal(v.witnesses[0].slope, "2");
  assert.equal(v.witnesses[1].slope, "-2");
});
test("Do not infer the teacher line or force a match when both examples miss", async () => {
  for (const y of ["3", "5", "7", "10", "42"]) {
    const v = await call(make(rising, [a, ["3", y]]));
    assert.equal(v.verdict, "ambiguous");
    assert.deepEqual(v.witnesses, verify(make()).witnesses);
    if (y === "5") {
      assert.ok(v.witnesses.every((w) => w.slope !== "4/3"));
      assert.equal(v.repair.answer, "4/3");
    }
  }
});
test("Agreement with every point precedes answer clues and sufficiency", async () => {
  const v = await call(make({ points: [a, b, ["4", "8"]], slope: "3", direction: "falls" }));
  assert.equal(v.verdict, "contradiction");
  assert.equal(v.conflicts.length, 3);
  assert.equal(v.conflicts[0].expected, "9");
  assert.ok(!v.repair);
  assert.equal((await call(make({ points: [a, ["0", "2"]] }))).verdict, "contradiction");
});
test("Normalize signed fractions and terminating decimals before deduplication", async () => {
  const v = await call(
    make({
      points: [
        ["-.5", "-0.0"],
        ["1/-2", "0"],
      ],
    }),
  );
  assert.equal(v.uniquePoints, 1);
  assert.equal(v.repeats, 1);
  assert.equal(v.verdict, "ambiguous");
  const descending = await call(
    make(
      {
        points: [
          ["-3", "2"],
          ["+1", ".8"],
        ],
      },
      [
        ["1", ".80"],
        ["-3", "2"],
      ],
    ),
  );
  assert.equal(descending.answer, "-3/10");
  assert.equal(descending.source.intercept, "11/10");
});
test("A clue outside the source interval remains visible and anchors both examples", async () => {
  const v = await call(
    make({
      points: [
        ["-4/2", "-3"],
        ["-2", "-3"],
      ],
    }),
  );
  assert.deepEqual(v.visible, [["-2", "-3"]]);
  assert.deepEqual(
    v.witnesses.map((line) => valueAt(line, "-2")),
    ["-3", "-3"],
  );
  assert.deepEqual(v.repair.facts.points, [["-4/2", "-3"], b]);
});
test("Underdetermined intercept does not imply ambiguous slope", async () => {
  const horizontal = [
    ["-1", "2"],
    ["1", "2"],
  ];
  assert.equal((await call(make({ points: [], direction: "level" }, horizontal))).answer, "0");
  assert.equal((await call(make({ points: [] }, horizontal, "direction"))).verdict, "needs_review");
  assert.equal((await call(make({ points: [], slope: "2" }))).verdict, "answer_revealed");
});
test("Very small run and large rise stay exact", async () => {
  const src = [
    ["999999.999998", "-999999.999999"],
    ["999999.999999", "999999.999999"],
  ];
  const result = await call(make({ points: src }, src));
  assert.equal(result.source.run, "1/1000000");
  assert.equal(result.answer, "1999999999998");
  assert.equal(valueAt(result.source, "999999999998/1000000"), "-999999999999/1000000");
});
test("Invalid geometry defers. Invalid input never silently changes the proof", async () => {
  for (const source of [
    [a, a],
    [a, ["0", "3"]],
  ]) {
    const v = await call(make(rising, source));
    assert.equal(v.verdict, "needs_review");
    assert.ok(!v.repair);
    assert.ok(!v.source);
  }
  for (const field of [
    "0/0",
    "3/0",
    "5e2",
    "1.1234567",
    "1 + 2",
    "hello",
    "NaN",
    null,
    3,
    "1234567",
    " ",
  ]) {
    assert.equal((await send(make({ points: [["3", field]] }))).status, 400);
  }
  for (const invalid of [
    null,
    {},
    [],
    { ...make(), answer: 3 },
    make({ points: [], extra: true }),
    make({ points: Array(9).fill(a) }),
    make(rising, [a]),
    make({ points: ["a"] }),
  ]) {
    assert.equal((await send(invalid)).status, 400);
  }
});
