// Deterministic multinomial logistic regression with L2 regularization.
// Holdout inputs are never loaded by this program.
import { readFileSync, writeFileSync } from "node:fs";
import { features, predict } from "../server/features.mjs";
const corpus = JSON.parse(readFileSync(new URL("training.json", import.meta.url), "utf8"));
const labels = ["partial", "points", "slope", "unsupported"];
const rows = labels.flatMap((label, i) => corpus[label].map((t) => [features(t), i]));
const words = [...new Set(rows.flatMap(([x]) => Object.keys(x)))].sort();
const zeros = () => Object.fromEntries(words.map((t) => [t, [0, 0, 0, 0]]));
const weights = zeros();
for (let e = 0; e < 380; e++) {
  const grad = zeros();
  for (const [row, y] of rows) {
    const p = predict(weights, row);
    for (const [t, x] of Object.entries(row))
      for (let k = 0; k < 4; k++) grad[t][k] += x * (p[k] - (k === y ? 1 : 0));
  }
  for (const term of words)
    for (let k = 0; k < 4; k++)
      weights[term][k] -= 0.55 * (grad[term][k] / rows.length + 0.0015 * weights[term][k]);
}
for (const t of words) weights[t] = weights[t].map((v) => Number(v.toFixed(7)));
writeFileSync(
  new URL("../server/model.json", import.meta.url),
  JSON.stringify({
    name: "Line Reader",
    version: "1.0",
    type: "multinomial logistic regression",
    samples: rows.length,
    labels,
    weights,
  }) + "\n",
);
console.log("Line Reader trained on %d descriptions, %d features.", rows.length, words.length);
