import { classify } from "./read.ts";
import { reviewDraft } from "./review.ts";
export { validate } from "./review.ts";
export type { Draft, Report, Completed } from "./review.ts";

// In the hosted app, only the Worker has the trained model weights.
export function assess(data: unknown) {
  return reviewDraft(data, classify);
}
