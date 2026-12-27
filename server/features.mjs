// Identical transform for training and inference. No question or source points enter the model.
const pair = /\(\s*[-+−]?\d+(?:\.\d+)?\s*,\s*[-+−]?\d+(?:\.\d+)?\s*\)/g;
export const pointsIn = (s) => s.match(pair) || [];
export const directionWords =
  /\b(?:rises?|rising|rise|falls?|falling|climbs?|ascend\w*|descend\w*|increas\w*|decreas\w*|upward\w*|downward\w*|goes up|goes down|(?:positive|negative) (?:slope|gradient|rate of change))\b/i;
export const slopeWords = /\b(?:slope(?!s)|gradient|rate of change)\b/i;
export const otherShapes =
  /\b(?:curv\w*|vertical (?:straight )?line|parallel to the (?:y[- ]?axis|vertical axis)|non[- ]?linear|parabol\w*|quadratic|cubic|circle|ellipse|sine|tangent|scatter\w*|chart|bars?|wave|exponential|histogram|triangle|broken line|piecewise|two (?:different )?lines|table|undefined|no line|railway|pie|temperature|ski)\b/i;
const numerals =
  /(?:\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|half|third|quarter)\b|[-+−]?\d+(?:\.\d+)?(?:\/\d+)?)/gi;
export function features(text) {
  // Fractions in coordinate pairs get the same trained token as decimal pairs.
  const fractionPart = String.raw`[-+−]?(?:\d+\s*\/\s*[-+−]?\d+|\d*\.\d+|\d+)`;
  const numericalPair = new RegExp(
    "\\(\\s*" + fractionPart + "\\s*,\\s*" + fractionPart + "\\s*\\)",
    "g",
  );
  const a = text
    .toLowerCase()
    .replace(numericalPair, " pointtoken ")
    .replace(numerals, " numtoken ");
  const tokens = a.match(/[a-z]+/g) || [];
  const n = text.match(numericalPair)?.length ?? 0;
  const row = Object.create(null);
  for (let i = 0; i < tokens.length; i++) {
    row["w:" + tokens[i]] = 0.38;
    if (i) row["b:" + tokens[i - 1] + " " + tokens[i]] = 0.33;
  }
  for (const [key, val] of Object.entries({
    point: n === 1,
    multiple: n > 1,
    numeral: a.includes("numtoken"),
    rate: slopeWords.test(a),
    direction: directionWords.test(a),
    geometry: otherShapes.test(a),
    line: /\b(line|linear|straight)\b/.test(a),
    intercept: /\b(intercept|axis|origin)\b/.test(a),
    amount: /\b(?:slope|gradient|rate of change)\b(?:\W+\w+){0,6}\W+numtoken/.test(a),
    signOnly: /\b(negative|positive) (slope|gradient|rate of change)/.test(a),
    outside: !n && !/\b(line|linear|slope|gradient|rate of change|intercept)\b/.test(a),
  }))
    if (val)
      row["f:" + key] = ["geometry", "multiple", "amount", "outside"].includes(key) ? 2.4 : 1.25;
  row.bias = 1;
  return row;
}
export function softmax(scores) {
  const top = Math.max(...scores),
    values = scores.map((x) => Math.exp(x - top));
  const total = values.reduce((a, b) => a + b, 0);
  return values.map((x) => x / total);
}
export function predict(weights, row) {
  const scores = [0, 0, 0, 0];
  for (const [term, value] of Object.entries(row)) {
    const w = weights[term];
    if (w) for (let k = 0; k < 4; k++) scores[k] += value * w[k];
  }
  return softmax(scores);
}
