import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import worker from "../dist/server/index.js";
const port = Number(process.env.PORT || 5197);
// Test-only delay belongs to the local server and cannot be triggered over HTTP.
let delayFirst = process.env.DELAY_FIRST_AGENT_MS === "6000";
// Local-only failure simulation. Count agent requests, never browser visits.
let remaining = Number(process.env.FAIL_AGENT_AT);
const origin = "http://127.0.0.1:" + port;
createServer(async (req, res) => {
  try {
    const audit = process.env.AUDIT === "1";
    if (audit && ["/axe.min.js", "/audit.js"].includes(req.url)) {
      const file =
        req.url === "/axe.min.js" ? "node_modules/axe-core/axe.min.js" : "scripts/audit.js";
      res.writeHead(200, { "Content-Type": "text/javascript", "Cache-Control": "no-store" });
      res.end(await readFile(file));
      return;
    }
    const body = ["GET", "HEAD"].includes(req.method) ? undefined : req;
    const request = new Request(new URL(req.url, origin), {
      method: req.method,
      headers: req.headers,
      body,
      duplex: "half",
    });
    if (req.url === "/api/agent" && req.method === "POST" && --remaining === 0) {
      const { respond } = await import("../server/respond.ts");
      const { reviewDraft } = await import("../server/review.ts");
      const failure = respond(await request.json(), (draft) =>
        reviewDraft(draft, () => {
          throw new Error("Local model unavailable");
        }),
      );
      res.writeHead(failure.status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(failure.body));
      return;
    }
    const defer = delayFirst && req.url === "/api/agent" && req.method === "POST";
    if (defer) delayFirst = false;
    const response = await worker.fetch(request);
    if (defer) await new Promise((r) => setTimeout(r, 6000));
    res.writeHead(response.status, Object.fromEntries(response.headers));
    if (audit && req.url === "/" && req.method === "GET") {
      res.end(
        (await response.text()).replace(
          "</body>",
          '<script defer src="/axe.min.js"></script><script defer src="/audit.js"></script></body>',
        ),
      );
    } else res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(500);
    res.end("Unable to load the example.");
  }
}).listen(port, "127.0.0.1", () => console.log("Local: " + origin));
