import { useEffect, useReducer } from "react";
import { respond } from "../server/respond";
import { initial, transition, requestAgent } from "./session";
import type { Report } from "../server/agent";
declare const OfflineService: { assess: (input: unknown) => Report };
// The file build includes the same classifier and tools inside the HTML.
// Hosted builds keep model weights and the agent on the server.
async function inFile(_path: string, options: RequestInit) {
  const { body, status } = respond(JSON.parse(String(options.body)), OfflineService.assess);
  return Response.json(body, { status });
}
export function useSession() {
  const [s, act] = useReducer(transition, undefined, () => initial());
  useEffect(() => {
    if (s.stage !== "checking") return;
    const controller = new AbortController(),
      ticket = s.ticket;
    let current = true;
    requestAgent(s.input, controller, location.protocol === "file:" ? inFile : fetch)
      .then((report) => {
        if (current) act({ type: "resolve", report, ticket });
      })
      .catch((error) => {
        if (current)
          act({
            type: "fail",
            ticket,
            error: error.message,
          });
      });
    return () => {
      current = false;
      controller.abort();
    };
  }, [s.stage, s.ticket, s.input]);
  return { s, act };
}
