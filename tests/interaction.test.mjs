import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { verify } from "../server/proof.ts";
import { assess } from "../server/agent.ts";
import { ruler, say } from "../src/ruler.ts";
import { initial, transition, sample, learner } from "../src/session.ts";
import worker from "../dist/server/index.js";

const guided = (y = "7") => ruler(assess(sample(y)).proof, true);
const other = (n) =>
  ruler(
    verify({
      task: "slope",
      source: [
        ["0", "0"],
        ["5", "5"],
      ],
      facts: { points: [[n, n]] },
    }),
  );

test("Meet and Compare give exact heights and a useful nonvisual reading", () => {
  const g = guided();
  assert.equal(g.steps.length, 13);
  const atMeet = g.at(g.joint);
  assert.equal(atMeet.x, "0");
  assert.deepEqual(atMeet.readings, ["1", "1"]);
  assert.equal(atMeet.exactGap, "0");
  assert.match(atMeet.description, /Both lines meet here/);
  const compare = g.at(g.far);
  assert.equal(compare.x, "3");
  assert.deepEqual(compare.readings, ["7", "10"]);
  assert.equal(compare.exactGap, "3");
  assert.equal(compare.description, "x equals 3. Line 1 height 7. Line 2 height 10. Gap 3 units.");
});
test("An off-grid intersection has its own exact ruler stop and pointer position", () => {
  const g = other("2");
  assert.equal(g.steps.length, 14);
  assert.equal(g.at(g.joint).x, "2");
  assert.deepEqual(g.at(g.joint).readings, ["2", "2"]);
  for (const [i, x] of g.steps.entries()) assert.equal(g.closest(g.X(x)), i);
  assert.equal(g.closest(-10), 0);
  assert.equal(g.closest(500), g.last);
  assert.equal(other("4").far, 0);
  assert.equal(g.far, g.last);
});
test("The selected height reverses the result without rescaling the drawing", () => {
  const a = guided(),
    b = guided("10");
  assert.equal(a.matching, 0);
  assert.equal(b.matching, 1);
  for (const key of ["left", "right", "low", "high", "steps", "lines"])
    assert.deepEqual(a[key], b[key]);
  assert.deepEqual(a.at(a.far), b.at(b.far));
});
test("When neither example matches, the confirmed line has its own reading", () => {
  const g = guided("5");
  assert.equal(g.matching, -1);
  assert.ok(g.showSource);
  assert.deepEqual(g.at(g.far).readings, ["7", "10", "5"]);
  assert.match(g.at(g.far).description, /Source height 5/);
  assert.equal(g.at(g.far).exactGap, "3");
  assert.equal(ruler(assess(sample("5")).proof).showSource, false);
});
test("Arrow-step fractions, signs and singular units are readable", () => {
  const g = guided();
  assert.equal(
    g.at(11).description,
    "x equals 11 over 4. Line 1 height 13 over 2. Line 2 height 37 over 4. Gap 11 over 4 units.",
  );
  assert.equal(g.at(4).units, "unit");
  assert.equal(say("-7/12"), "negative 7 over 12");
  assert.equal(say("−3/5"), "negative 3 over 5");
});
test("Single, flat and conflicting graphs keep a usable scale", () => {
  const source = [
    ["-1", "2"],
    ["3", "2"],
  ];
  const flat = ruler(verify({ task: "slope", source, facts: { points: source } }));
  assert.equal(flat.two, false);
  assert.equal(flat.joint, -1);
  assert.equal(flat.Y("2"), 140);
  assert.deepEqual(flat.at(6).readings, ["2"]);
  const conflict = ruler(verify({ task: "slope", source, facts: { points: [["0", "-3"]] } }));
  assert.equal(conflict.low, "-3");
  assert.deepEqual(conflict.conflicts, [["0", "-3"]]);
});
test("A point edit keeps only the clues until fresh verification, including Undo", () => {
  const finish = (s) =>
    transition(s, {
      type: "resolve",
      ticket: s.ticket,
      report: { ...assess(s.input), run: "test" },
    });
  const review = transition(finish(transition(initial(), { type: "run" })), { type: "review" });
  const waiting = transition(review, { type: "replace", input: sample("10") });
  assert.equal(waiting.stage, "checking");
  assert.deepEqual(waiting.pendingClues, review.report.scan.facts);
  assert.equal(waiting.report, undefined);
  assert.equal(learner(transition(waiting, { type: "approve" })), undefined);
  assert.equal(
    transition(waiting, { type: "resolve", ticket: review.ticket, report: review.report }),
    waiting,
  );
  const checked = finish(waiting);
  assert.equal(checked.stage, "review");
  assert.equal(checked.pendingClues, undefined);
  assert.equal(checked.report.repair.answer, "3");
  const undo = transition(checked, { type: "undo" });
  assert.equal(undo.report, undefined);
  assert.equal(finish(undo).report.repair.answer, "2");
  const failed = transition(undo, { type: "fail", ticket: undo.ticket, error: "offline" });
  assert.equal(failed.pendingClues, undefined);
  assert.equal(failed.report, undefined);
});
test("Key text, graph and focus colors pass contrast checks on representative backgrounds", () => {
  const css = ["styles", "lab", "access"]
    .map((f) => readFileSync(new URL("../src/" + f + ".css", import.meta.url), "utf8"))
    .join("\n")
    .toLowerCase();
  const lum = (hex) =>
    hex
      .match(/../g)
      .map((c) => parseInt(c, 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  function check(fg, bg, limit = 4.5) {
    assert.ok(css.includes("#" + fg), "Check current CSS token " + fg);
    const ratio = (Math.max(lum(fg), lum(bg)) + 0.05) / (Math.min(lum(fg), lum(bg)) + 0.05);
    assert.ok(ratio >= limit, fg + " on " + bg + " " + ratio);
  }
  for (const ink of [
    "fff7e9",
    "e4eafa",
    "c3cde3",
    "ffd598",
    "bbfbd3",
    "ffd1a7",
    "72e5ff",
    "ffb274",
    "9bffcc",
  ])
    check(ink, "27345c");
  for (const accent of ["ffd598", "bbfbd3", "ffd1a7"]) check("080e25", accent);
  check("8698b9", "0b162e", 3);
  check("fff394", "27345c", 3);
});
test("Local axe diagnostics are absent from the deployed page and script", async () => {
  for (const path of ["/", "/app.js"]) {
    const res = await worker.fetch(new Request("https://example.org" + path));
    assert.equal(res.status, 200);
    assert.doesNotMatch(await res.text(), /axe\.min\.js|\/audit\.js|Run accessibility checks/);
  }
});
