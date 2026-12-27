import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../dist/server/index.js";
import heldout from "./unseen.json" with { type: "json" };
import train from "../scripts/training.json" with { type: "json" };
const origin = "https://example.org";
const call = (url, opts = {}) => worker.fetch(new Request(origin + url, opts));
const post = (obj, headers = {}) =>
  call("/api/read", {
    method: "POST",
    headers: { "content-type": "application/json", origin, ...headers },
    body: JSON.stringify(obj),
  });
const read = async (description, question = "slope") => {
  const response = await post({ description, question });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const result = await response.json();
  assert.equal(result.model, "Line Reader");
  assert.equal(result.run.length, 36);
  return result;
};
test("Routes and client boundary", async () => {
  const page = await call("/");
  assert.equal(page.status, 200);
  assert.match(await page.text(), /\/app\.js/);
  const src = await (await call("/app.js")).text();
  assert.ok(src.length > 100000);
  assert.doesNotMatch(
    src,
    /multinomial logistic regression|b:line rises|BEGIN PRIVATE KEY|OPENAI_API_KEY|ghp_[A-Za-z0-9]{32,}/,
  );
  assert.equal((await call("/style.css")).status, 200);
  for (const url of [
    "/server/model.json",
    "/scripts/training.json",
    "/.env",
    "/.openai/hosting.json",
    "/tests/unseen.json",
  ])
    assert.equal((await call(url)).status, 404);
});
test("Reject malformed, cross-origin, oversized and non-learner inputs", async () => {
  const valid = { description: "The line rises.", question: "slope" };
  assert.equal((await call("/api/read")).status, 405);
  assert.equal((await post(valid, { "content-type": "text/plain" })).status, 415);
  assert.equal((await post(valid, { origin: "https://other.example" })).status, 403);
  assert.equal(
    (
      await post({
        ...valid,
        sourcePoints: [
          [1, 2],
          [3, 4],
        ],
      })
    ).status,
    400,
  );
  assert.equal((await post({ ...valid, question: "area" })).status, 400);
  assert.equal((await post({ ...valid, description: "a".repeat(361) })).status, 400);
  assert.equal((await post({ ...valid, description: "a".repeat(4097) })).status, 413);
  assert.equal((await post(null)).status, 400);
  assert.equal(
    (
      await call("/api/read", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{",
      })
    ).status,
    400,
  );
});
test("A different question changes the check, and new requests get independent runs", async () => {
  const text = "A straight line rises from left to right and crosses the vertical axis at 1.";
  const a = await read(text),
    b = await read(text, "direction"),
    c = await read(text);
  assert.notEqual(c.run, a.run);
  assert.equal(a.action, "Check for a missing point");
  assert.equal(b.action, "Possible direction clue");
  assert.deepEqual(b.evidence, ["rises"]);
});
test("Both review states quote the chosen point and reject duplicates", async () => {
  for (const y of [7, 10]) {
    const p = await read("A straight line passes through (0, 1) and (3, " + y + ").");
    assert.equal(p.action, "Two distinct points");
    assert.deepEqual(p.evidence, ["(0, 1)", "(3, " + y + ")"]);
  }
  assert.equal((await read("The line contains (0, 1) and (0, 1).")).action, "Repeated point");
});
test("Unsupported or ambiguous wording gets routed to a teacher", async () => {
  for (const d of [
    "The parabola passes through (0, 1) and (3, 7).",
    "Find the slope of the line in exercise 2.",
    "The line doesn’t rise.",
    "It rises then falls.",
    "The line passes through (1, 2) and (1.00000000000000000001, 2).",
    "A vertical line through (3, 9).",
  ]) {
    assert.equal((await read(d, "direction")).action, "Review needed", d);
  }
  assert.equal(
    (await read("The straight line has a gradient of 5/8.")).action,
    "Possible answer clue",
  );
});
test("Held-out structure labels only, 5 per class, distinct from training", async () => {
  const seen = new Set(Object.values(train).flat());
  assert.equal(seen.size, 100);
  assert.equal(new Set(heldout.map((c) => c.description)).size, 20);
  const failures = [];
  for (const c of heldout) {
    assert.ok(!seen.has(c.description));
    const out = await read(c.description, c.question);
    if (out.label !== c.expected) failures.push([c.description, c.expected, out.label]);
  }
  console.log("Held-out labels", heldout.length - failures.length, "/", heldout.length);
  assert.deepEqual(failures, []);
});
