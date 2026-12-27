import { reviewDraft } from "../server/review.ts";
import type { Completed, Draft, Prediction } from "../server/review.ts";

function prediction(p: Prediction): Prediction {
  if (
    !p ||
    !["slope", "points", "partial", "unsupported"].includes(p.label) ||
    !Number.isFinite(p.score) ||
    p.score < 0 ||
    p.score > 1 ||
    p.model !== "Line Reader" ||
    typeof p.version !== "string" ||
    !/^\d+(?:\.\d+)*$/.test(p.version)
  )
    throw new Error("Missing model result");
  return { model: p.model, version: p.version, score: p.score, label: p.label };
}

// Ignore object key order. Do not traverse untrusted data beyond the known
// structure of the locally reconstructed result. The comparison is JSON-only.
function agrees(expected: unknown, received: unknown): boolean {
  if (expected === received) return true;
  if (
    !expected ||
    !received ||
    typeof expected !== "object" ||
    typeof received !== "object" ||
    Array.isArray(expected) !== Array.isArray(received)
  )
    return false;
  const fields = Object.entries(expected).filter(([, v]) => v !== undefined);
  return (
    fields.length === Object.keys(received).length &&
    fields.every(
      ([k, v]) => Object.hasOwn(received, k) && agrees(v, (received as Record<string, unknown>)[k]),
    )
  );
}

export function checkReply(input: Draft, reply: unknown): Completed {
  const r = reply as Completed;
  if (!r || typeof r.run !== "string" || !r.run.trim() || r.run.length > 100)
    throw new Error("Missing run");
  // The server supplies classification, never trusted evidence or arithmetic.
  // Replay extraction and verification against the request without model weights.
  let pass = 0;
  const expected = reviewDraft(input, () => prediction(pass++ === 0 ? r.scan : r.repair!.scan));
  const checked = { ...expected, run: r.run };
  if (!agrees(checked, r)) throw new Error("Inconsistent report");
  return checked;
}
