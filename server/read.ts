import model from "./model.json" with { type: "json" };
import { features, predict, pointsIn, directionWords, otherShapes } from "./features.mjs";

export type Question = "slope" | "direction";
export type Label = "slope" | "points" | "partial" | "unsupported";
export function classify(description: string) {
  const scores: number[] = predict(model.weights, features(description));
  const i = scores.indexOf(Math.max(...scores));
  const label = model.labels[i] as Label;
  const probability = scores[i];
  return {
    model: model.name,
    version: String(model.version),
    label,
    score: Math.round(probability * 1000) / 1000,
    probability,
  };
}
export function read(description: string, question: Question) {
  const { label, probability } = classify(description);
  const raw = pointsIn(description);
  const coordinates = raw.map((p: string) =>
    p.slice(1, -1).replaceAll("−", "-").split(",").map(Number),
  );
  const unique = new Set(coordinates.map((p: number[]) => p.join(",")));
  const xs = new Set(coordinates.map((p: number[]) => p[0]));
  const direction = description.match(directionWords)?.[0];
  const slope = description.match(
    /\b(?:slope|gradient|rate of change)\s*(?:(?:of|is|equals|measures|m|=)\s*){0,2}(?:(?:positive|negative|minus)\s+)?(?:[+−-]?\d+(?:\.\d+)?(?:\/\d+)?|zero|one(?: (?:half|third))?|two|three|four|five|six|seven|eight|nine|ten)\b/i,
  )?.[0];
  const outside = description.match(otherShapes)?.[0];
  const ambiguousDirection =
    /\b(rise\w*|rising|up\w*|climb\w*|asce\w*|increas\w*)\b/i.test(description) &&
    /\b(fall\w*|down\w*|desc\w*|decreas\w*)\b/i.test(description);
  const flag =
    description.match(/n['’]t\b|right to left|horizontal line|\.\d{7,}/i)?.[0] ||
    description.match(
      /\b(?:not|never|no|doesn't|isn't|unknown|missing|without|except|neither)\b/i,
    )?.[0];
  const clue = description.match(
    /\b(?:[xy][- ]intercept|origin|(?:vertical|horizontal|[xy])[- ]axis)\b/i,
  )?.[0];
  let message =
    "This wording needs a teacher’s review. Try one straight line and describe its clues in English.";
  let action = "Review needed",
    tool = "Scope check";
  let evidence: string[] = [];
  if (outside) evidence = [outside];
  else if (flag || ambiguousDirection) evidence = flag ? [flag] : [];
  else if (
    label !== "unsupported" &&
    probability >= 0.56 &&
    (!coordinates.length ||
      coordinates.every((p: number[]) =>
        p.every((v) => Number.isFinite(v) && Math.abs(v) <= 1000000),
      ))
  ) {
    if (question === "direction" && direction) {
      action = "Possible direction clue";
      tool = "Direction check";
      evidence = [direction];
      message = "This phrase may give away whether the line rises or falls.";
    } else if (label === "slope" && slope) {
      tool = "Answer clue check";
      evidence = [slope];
      action = question === "slope" ? "Possible answer clue" : "Check the sign";
      message =
        question === "slope"
          ? "The text appears to name the slope. Give two points instead so the learner can calculate it."
          : "A stated slope can reveal the direction through its sign.";
    } else if (label === "points" && raw.length >= 2) {
      tool = "Count distinct points";
      evidence = raw.slice(0, 3);
      if (unique.size === 1) {
        action = "Repeated point";
        message = "These coordinates describe just one point. A second distinct point would help.";
      } else if (xs.size === 1) {
        message = "These points share an x-value. Check for a vertical line before continuing.";
      } else if (unique.size > 2 || xs.size !== unique.size) {
        message = "Check that the points agree with a single straight line.";
      } else {
        action = "Two distinct points";
        message =
          "Two points with different x-values fix a straight line. Check both against the original graph.";
      }
    } else if (
      label === "partial" &&
      raw.length <= 1 &&
      question === "slope" &&
      (direction || clue || raw.length)
    ) {
      tool = "Find stated clues";
      evidence = [direction, ...raw, clue].filter(Boolean) as string[];
      action = "Check for a missing point";
      message =
        "I found fewer than two written coordinate pairs. Check whether another clue fixes the slope.";
    }
  }
  return {
    model: model.name,
    version: model.version,
    label,
    score: Math.round(probability * 1000) / 1000,
    tool,
    action,
    message,
    evidence,
  };
}
export type Reading = ReturnType<typeof read>;
