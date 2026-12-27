import { checkReply } from "./checkReply.ts";
import type { Completed, Draft } from "../server/agent.ts";
import type { Pair, Facts } from "../server/proof.ts";

export const questions = [
  "What is the slope of the line?",
  "Does the line rise or fall from left to right?",
  "Read the coordinates of point P directly from the grid.",
];
export const original =
  "A straight line rises from left to right and crosses the vertical axis at 1.";
export const sample = (height = "7"): Draft => ({
  question: questions[0],
  description: original,
  sourcePoints: [
    ["0", "1"],
    ["3", height],
  ],
});
export const presets = [
  { name: "Missing point", draft: sample() },
  { name: "Slope stated", draft: { ...sample(), description: "The slope is 2." } },
  {
    name: "Two points",
    draft: { ...sample(), description: "A straight line passes through (0, 1) and (3, 7)." },
  },
  {
    name: "Wrong height",
    draft: { ...sample(), description: "A straight line passes through (0, 1) and (3, 8)." },
  },
  {
    name: "Repeated point",
    draft: { ...sample(), description: "A straight line passes through (0, 1) and (0, 1)." },
  },
  {
    name: "Falling line",
    draft: {
      ...sample(),
      description: "The line falls as x increases and passes through (2, −1).",
      sourcePoints: [
        ["-1", "5"],
        ["2", "-1"],
      ] as [Pair, Pair],
    },
  },
  {
    name: "Two mismatches",
    draft: { ...sample(), description: "The line goes through (0, 1), (1/2, 3) and (2, 4)." },
  },
  { name: "Direction", draft: { ...sample(), question: questions[1] } },
  { name: "Other line", draft: sample("10") },
  {
    name: "Fractional slope",
    draft: {
      ...sample(),
      sourcePoints: [
        ["0", "1"],
        ["4", "3"],
      ] as [Pair, Pair],
      description: "A straight line passes through (0, 1) and (4, 3).",
    },
  },
  {
    name: "Grid reading",
    draft: {
      ...sample(),
      question: questions[2],
      description: "Point P is marked on a straight line that rises from left to right.",
    },
  },
];
export const pointLabel = (p: Pair) => "(" + p.join(", ") + ")";
export type Session = {
  stage: "edit" | "checking" | "failed" | "report" | "review" | "preview";
  input: Draft;
  ticket: number;
  report?: Completed;
  error?: string;
  failure?: { verdict: "unavailable"; teacherAction: "retry"; repair: null };
  approved?: string;
  previous?: Draft;
  choice?: string;
  returnReview?: boolean;
  pendingClues?: Facts;
};
export type Event =
  | { type: "open" | "edit" | "replace"; input: Draft; choice?: string }
  | { type: "run" | "undo" | "review" | "report" | "approve" | "revoke" | "modify" }
  | { type: "fail"; ticket: number; error: string }
  | { type: "resolve"; ticket: number; report: Completed };
export function initial(input: Draft = sample()): Session {
  return { stage: "edit", input, ticket: 0 };
}
export function transition(s: Session, e: Event): Session {
  const ticket = s.ticket + 1;
  switch (e.type) {
    case "open":
      return { stage: "checking", input: e.input, ticket, choice: e.choice };
    case "edit":
      return { stage: "edit", input: e.input, ticket };
    case "modify":
      return { stage: "edit", ticket, input: s.input };
    case "replace":
      return {
        stage: "checking",
        input: e.input,
        ticket,
        previous: s.input,
        pendingClues:
          s.stage === "review" && s.report?.task === "slope" ? s.report.scan.facts : undefined,
        returnReview: s.stage === "review",
      };
    case "undo":
      return s.previous
        ? {
            stage: "checking",
            input: s.previous,
            ticket,
            pendingClues:
              s.stage === "review" && s.report?.task === "slope" ? s.report.scan.facts : undefined,
            returnReview: s.stage === "review",
          }
        : s;
    case "run":
      return {
        stage: "checking",
        input: s.input,
        ticket,
        previous: s.previous,
        choice: s.choice,
        returnReview: s.returnReview,
      };
    case "fail":
      return s.stage === "checking" && s.ticket === e.ticket
        ? {
            ...s,
            stage: "failed",
            pendingClues: undefined,
            error: e.error,
            failure: { verdict: "unavailable", teacherAction: "retry", repair: null },
          }
        : s;
    case "resolve":
      return s.stage === "checking" && s.ticket === e.ticket
        ? {
            ...s,
            pendingClues: undefined,
            stage: s.returnReview && e.report.repair ? "review" : "report",
            report: e.report,
          }
        : s;
    case "review":
      return s.stage === "report" && s.report?.repair ? { ...s, stage: "review" } : s;
    case "report":
      return s.stage === "review" ? { ...s, stage: "report" } : s;
    case "approve": {
      const r = s.report;
      if (!r) return s;
      if (
        s.stage === "report" &&
        r.teacherAction === "keep_original" &&
        r.proof?.verdict === "sufficient"
      )
        return { ...s, stage: "preview", approved: s.input.description };
      if (
        s.stage === "review" &&
        r.teacherAction === "review_repair" &&
        r.repair?.proof.verdict === "sufficient" &&
        r.repair.answer === r.repair.proof.answer &&
        r.repair.scan.label === "points"
      )
        return { ...s, stage: "preview", approved: r.repair.description };
      return s;
    }
    case "revoke":
      return s.stage === "preview"
        ? { ...s, stage: s.report?.repair ? "review" : "report", approved: undefined }
        : s;
  }
}
export function learner(s: Session, revised = true) {
  if (s.stage !== "preview" || !s.approved) return;
  return { question: s.input.question, description: revised ? s.approved : s.input.description };
}
type Transport = (url: string, options: RequestInit) => Promise<Response>;
export async function requestAgent(
  input: Draft,
  cancel: AbortController,
  transport: Transport = fetch,
): Promise<Completed> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error("The agent did not respond within five seconds. Your draft is unchanged."));
      cancel.abort();
    }, 5000);
  });
  const operation = Promise.resolve().then(async () => {
    let res: Response;
    try {
      res = await transport("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: cancel.signal,
        cache: "no-store",
      });
    } catch {
      throw new Error(
        "Could not reach the service. Your draft is unchanged. Check your connection and retry.",
      );
    }
    if (res.status === 429)
      throw new Error("The service is busy. Your draft is unchanged. Wait a moment and retry.");
    if (res.status === 400 || res.status === 413)
      throw new Error("Check the wording and both source points. Your draft is unchanged.");
    if (!res.ok)
      throw new Error("The service is unavailable. Your draft is unchanged. Please retry.");
    try {
      if (!/^application\/json\b/i.test(res.headers.get("content-type") ?? "")) throw new Error();
      const result = await res.json();
      if (cancel.signal.aborted) throw new Error();
      return checkReply(input, result);
    } catch {
      throw new Error(
        "Could not verify this response against your draft. Your draft is unchanged. Please retry.",
      );
    }
  });
  try {
    return await Promise.race([operation, deadline]);
  } finally {
    clearTimeout(timer);
  }
}
