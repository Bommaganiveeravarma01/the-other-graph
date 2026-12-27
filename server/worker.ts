import { verify, InputError } from "./proof.ts";
import { respond } from "./respond.ts";
import { assess } from "./agent.ts";
import { read } from "./read.ts";
declare const ASSETS: Record<string, [string, string]>;
const headers = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src data:; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'",
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });
export default {
  async fetch(request: Request) {
    const url = new URL(request.url);
    if (
      url.pathname === "/api/agent" ||
      url.pathname === "/api/read" ||
      url.pathname === "/api/verify"
    ) {
      if (request.method !== "POST") return json({ error: "POST required" }, 405);
      const origin = request.headers.get("origin");
      if (
        origin &&
        origin !== url.origin &&
        request.headers.get("sec-fetch-site") !== "same-origin"
      )
        return json({ error: "Same origin required" }, 403);
      if (!/^application\/json(?:;|$)/i.test(request.headers.get("content-type") || ""))
        return json({ error: "Send JSON" }, 415);
      const reader = request.body?.getReader();
      if (!reader) return json({ error: "Input required" }, 400);
      let input;
      try {
        let size = 0,
          s = "";
        const decoder = new TextDecoder("utf-8", { fatal: true });
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.length;
          if (size > 4096) {
            await reader.cancel();
            return json({ error: "Input too long" }, 413);
          }
          s += decoder.decode(value, { stream: true });
        }
        input = JSON.parse(s + decoder.decode());
      } catch {
        return json({ error: "Invalid input" }, 400);
      }
      if (url.pathname === "/api/agent") {
        const { body, status } = respond(input, assess);
        return json(body, status);
      }
      if (url.pathname === "/api/verify") {
        try {
          return json(verify(input));
        } catch (e) {
          if (e instanceof InputError) return json({ error: e.message }, 400);
          throw e;
        }
      }
      if (
        typeof input?.description !== "string" ||
        !["slope", "direction"].includes(input.question) ||
        input.description.trim().length < 3 ||
        input.description.length > 360 ||
        Object.keys(input).length !== 2
      )
        return json({ error: "Use a short description and a supported question." }, 400);
      const reading = read(input.description.trim(), input.question);
      return json({ ...reading, run: crypto.randomUUID() });
    }
    if (!["GET", "HEAD"].includes(request.method)) return new Response(null, { status: 405 });
    const asset = ASSETS[url.pathname];
    if (!asset) return new Response("Page not found.", { status: 404, headers });
    return new Response(request.method === "HEAD" ? null : asset[1], {
      headers: { ...headers, "Content-Type": asset[0] },
    });
  },
};
