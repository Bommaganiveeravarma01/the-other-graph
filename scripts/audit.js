// Opt-in diagnostics for the loopback preview only. Never bundled into the app.
// Audit the current screen using the button below the footer or Alt+Shift+A.
const panel = document.createElement("aside");
panel.setAttribute("aria-label", "Local test report");
panel.style.cssText =
  "font:16px/1.5 system-ui;background:white;color:#102041;overflow-wrap:anywhere;padding:12px";
const action = document.createElement("button");
action.textContent = "Run accessibility checks";
const report = document.createElement("pre");
report.style.cssText = "white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.5 monospace";
panel.append(action, report);
document.body.append(panel);
async function inspect() {
  if (action.disabled) return;
  action.disabled = true;
  report.textContent = "Scanning…";
  try {
    const root = document.querySelector("#root");
    const results = await axe.run(
      { exclude: [['aside[aria-label="Local test report"]']] },
      {
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"],
        },
        resultTypes: ["violations", "incomplete"],
      },
    );
    const controls = [
      ...(root.querySelector("dialog[open]") || root).querySelectorAll(
        "button, input,select,textarea,summary,a[href]",
      ),
    ];
    const compact = [];
    for (const el of controls) {
      if (!el.getClientRects().length || el.classList.contains("skip")) continue;
      const target = el.type === "checkbox" ? el.closest("label") : el;
      const b = target.getBoundingClientRect();
      if (b.width < 43.95 || b.height < 43.95)
        compact.push(
          (el.getAttribute("aria-label") || el.innerText || el.type).trim() +
            " " +
            Math.round(b.width) +
            "×" +
            Math.round(b.height),
        );
    }
    const overflow = [
      ...root.querySelectorAll(
        "main, .labInputs, header, footer, .actions, .traceBook, .field,.editors,.labBar,.labIntro,.details,.intro,article,.labAction,.readline,.probe,select",
      ),
    ]
      .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 2)
      .map((el) => (el.className || el.tagName) + " +" + (el.scrollWidth - el.clientWidth));
    const motion = [];
    if (root.querySelector(".still")) {
      for (const el of root.querySelectorAll(".still *")) {
        for (const pseudo of [null, "::before", "::after"]) {
          const styles = getComputedStyle(el, pseudo);
          if (styles.animationName !== "none" || styles.transitionDuration !== "0s") {
            motion.push(el.tagName + (pseudo || ""));
          }
        }
      }
    }
    report.textContent = [
      "Audit complete · " +
        innerWidth +
        " × " +
        innerHeight +
        " · " +
        (root.querySelector("dialog h2")?.textContent ?? root.querySelector("h1")?.textContent ?? "Working"),
      "Passed rules " +
        results.passes.length +
        " · Violations " +
        results.violations.length +
        " · Incomplete " +
        results.incomplete.length,
      ...results.violations.map(
        (r) =>
          r.id +
          " " +
          r.nodes
            .slice(0, 6)
            .map((n) => n.target.join(" ") + " " + n.failureSummary)
            .join(" | "),
      ),
      ...results.incomplete.map(
        (r) =>
          "Review " +
          r.id +
          " (" +
          r.nodes.length +
          ") " +
          r.nodes
            .slice(0, 5)
            .map((n) => n.target.join(" "))
            .join(", "),
      ),
      "Viewport overflow " +
        Math.max(0, document.documentElement.scrollWidth - innerWidth) +
        " · Content overflow " +
        (overflow.join(", ") || "none"),
      "Targets below 44 px " + (compact.join(", ") || "none"),
      ...(root.querySelector(".still")
        ? ["Remaining CSS motion " + (motion.join(", ") || "none")]
        : []),
    ].join("\n");
  } catch (e) {
    report.textContent = "Check failed " + e.message;
  } finally {
    action.disabled = false;
  }
}
action.onclick = inspect;
document.addEventListener("keydown", (e) => {
  if (e.altKey && e.shiftKey && e.code === "KeyA") {
    e.preventDefault();
    inspect();
  }
});
