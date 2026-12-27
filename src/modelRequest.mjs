// The same deadline applies to reading the body and waiting for the headers.
// Settle the race even if a transport ignores cancellation and replies later.
export function requestReading(text, question, controller, transport = fetch) {
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error("Model timed out"));
      controller.abort();
    }, 5000);
  });
  const operation = Promise.resolve()
    .then(() =>
      transport("/api/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: text, question }),
        signal: controller.signal,
        cache: "no-store",
      }),
    )
    .then((r) => {
      if (!r.ok) throw new Error("Reading failed");
      return r.json();
    });
  return Promise.race([operation, deadline]).finally(() => clearTimeout(timer));
}
