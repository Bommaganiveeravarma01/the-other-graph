import { InputError } from "./proof.ts";
import type { Report } from "./review.ts";

// A model failure and an invalid draft need different recovery paths.
// Never return an incomplete report, unverified suggestion or exception text.
export function respond(input: unknown, run: (input: unknown) => Report) {
  try {
    return { status: 200, body: { ...run(input), run: crypto.randomUUID() } };
  } catch (e) {
    if (e instanceof InputError) return { status: 400, body: { error: e.message } };
    return { status: 503, body: { error: "The check could not be completed. Please retry." } };
  }
}
