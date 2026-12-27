import { createRoot } from "react-dom/client";
import { useRef, useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  BookOpen,
  ChartNoAxesCombined,
  Info,
  PencilLine,
  Play,
  RotateCcw,
  Square,
  Undo2,
  X,
} from "lucide-react";
import { Notebook } from "./Notebook";
import { useSession } from "./Reader";
import { Review, Editor, Waiting, offline } from "./Review";
import { original, sample, learner, questions } from "./session";
import { ProofLab } from "./ProofLab";
import { say } from "./ruler";
import { Sky, SkyContext, skies } from "./Sky";

function Voice({ text, question }: { text: string; question: string }) {
  const [playing, play] = useState(false),
    [error, fail] = useState(false);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  function stop() {
    if (utterance.current) {
      utterance.current = null;
      window.speechSynthesis?.cancel();
    }
    play(false);
  }
  useEffect(() => {
    fail(false);
    return stop;
  }, [text]);
  function toggle() {
    if (playing) {
      stop();
      return;
    }
    fail(false);
    try {
      const spoken = text.replace(
        /\(([−+.\-\d/]+),\s*([−+.\-\d/]+)\)/g,
        (_match, x, y) => "the point " + say(x) + ", comma " + say(y),
      );
      const u = new SpeechSynthesisUtterance(question + " " + spoken);
      u.lang = "en";
      u.rate = 0.93;
      u.onend = () => {
        if (utterance.current === u) stop();
      };
      u.onerror = () => {
        if (utterance.current === u) {
          fail(true);
          stop();
        }
      };
      utterance.current = u;
      play(true);
      window.speechSynthesis.speak(u);
    } catch {
      fail(true);
      stop();
    }
  }
  return (
    <div className="sound">
      <button onClick={toggle} className={"listen " + (playing ? "playing" : "")}>
        {playing ? <Square fill="currentColor" /> : <Play fill="currentColor" />}
        {playing ? "Stop" : "Listen"}
        <span aria-hidden="true" className="wave">
          {[4, 10, 17, 9, 19, 13, 7, 16, 9, 13, 5].map((h, i) => (
            <i key={i} style={{ height: h, animationDelay: -i * 0.102 + "s" }} />
          ))}
        </span>
      </button>
      {error && <span role="status">Voice unavailable. The same text is above.</span>}
    </div>
  );
}
function Brand() {
  return (
    <div className="brand">
      <svg
        viewBox="0 0 48 44"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M24 38C19 31 9 30 3 30V10L8 11M24 38C29 31 39 30 45 30V10L40 11" />
        <path d="M24 35C20 28 13 25 8 24V5C15 7 20 10 24 16V35ZM24 35C28 28 35 25 40 24V14L24 23" />
        <path
          d="M33 0Q34 8 41 8Q34 9 33 16Q32 9 25 8Q32 8 33 0"
          stroke="none"
          fill="currentColor"
        />
      </svg>
      The Other Graph
    </div>
  );
}
function Title({ a, b }: { a: string; b: string }) {
  return (
    <h1 tabIndex={-1}>
      {a}{" "}
      <em>
        {b}
        <svg viewBox="0 0 190 19" aria-hidden="true" preserveAspectRatio="none">
          <path d="M2 17Q75 -2 178 5L189 9Q98 4 2 19Z" fill="currentColor" />
        </svg>
      </em>
    </h1>
  );
}
function Dialog({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const opener = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      aria-labelledby="dt"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <article>
        <div className="between">
          <h2 id="dt">{title}</h2>
          <button className="close" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </article>
    </dialog>
  );
}
type Modal = "Reading options" | "About this project" | null;
const startRoute = () =>
  location.hash === "#proof" ? "proof" : location.hash === "#agent" ? "agent" : "puzzle";
function App() {
  const { s, act } = useSession();
  const [route, setRoute] = useState(startRoute),
    [revised, revise] = useState(true);
  const [modal, open] = useState<Modal>(null);
  const [prefs, update] = useState([
    false,
    false,
    matchMedia("(prefers-reduced-motion: reduce)").matches,
  ]);
  const focus = useRef<HTMLDivElement>(null);
  const previousView = useRef<{ route: string; rechecking: boolean } | null>(null);
  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => update((p) => [p[0], p[1], mq.matches]);
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  function navigate(to: "puzzle" | "proof" | "agent") {
    location.hash = to;
    setRoute(to);
  }
  function restart() {
    act({ type: "edit", input: sample() });
    navigate("puzzle");
  }
  function edit() {
    act({ type: "modify" });
    navigate("agent");
  }
  useEffect(() => {
    function change() {
      const to = startRoute();
      setRoute(to);
      open(null);
      if (to === "puzzle") act({ type: "edit", input: sample() });
      if (to === "proof" && s.stage === "preview") act({ type: "revoke" });
    }
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, [s.stage]);
  const puzzle = route === "puzzle";
  const view = learner(s, revised);
  const preview = !!view && route === "agent";
  const step = puzzle
    ? 0
    : preview
      ? 3
      : s.stage === "review" || (s.stage === "checking" && s.returnReview)
        ? 2
        : 1;
  const [mode, setMode] = useState(0);
  const lab = route === "proof";
  const reading = puzzle || preview;
  const editing =
    route === "agent" &&
    (s.stage === "edit" ||
      s.stage === "failed" ||
      (s.stage === "checking" && !s.returnReview && !s.choice));
  const question = preview ? view!.question : questions[0];
  const description = preview ? view!.description : original;
  const full = s.stage === "report" || s.stage === "review";
  const seed =
    full && s.report?.proof && s.report.verdict !== "needs_review" && s.report.task
      ? { source: s.input.sourcePoints, facts: s.report.scan.facts, task: s.report.task }
      : undefined;
  useEffect(() => {
    const from = previousView.current;
    previousView.current = { route, rechecking: !!s.pendingClues };
    // First Tab should reach Skip to content. Only manage focus on view changes.
    if (!from || (route === "proof" && from.route === route)) return;
    if (!preview) revise(true);
    if (route === "agent" && s.stage === "checking" && s.pendingClues) return;
    if (route === "agent" && from.route === route && from.rechecking && s.stage === "review") {
      const el = focus.current?.querySelector<HTMLInputElement>("input[name=height]:checked");
      if (el) {
        // Keep focus if the reader has already moved to another control.
        if (
          document.activeElement === document.body ||
          document.activeElement?.matches("input[name=height]")
        )
          el.focus({ preventScroll: true });
        return;
      }
    }
    window.scrollTo(0, 0);
    if (s.stage !== "checking" || route !== "agent" || s.choice)
      focus.current?.querySelector("h1")?.focus({ preventScroll: true });
  }, [s.stage, route]);
  const settings = (
    <button
      className="prefs"
      onClick={() => open("Reading options")}
      aria-label="Reading options"
      aria-haspopup="dialog"
    >
      <span aria-hidden="true">Aa</span>
      <span className="prefName">Reading options</span>
    </button>
  );
  const dialog = modal && (
    <Dialog title={modal} close={() => open(null)}>
      {modal === "Reading options" ? (
        <>
          {["Larger text", "High contrast", "Reduce motion"].map((item, i) => (
            <label key={item} className="setting">
              {item}
              <input
                type="checkbox"
                checked={prefs[i]}
                onChange={() => update(prefs.map((v, j) => (i === j ? !v : v)))}
              />
            </label>
          ))}
          <button className="primary finish" onClick={() => open(null)}>
            Done
          </button>
        </>
      ) : (
        <div className="about">
          <p>
            Can a learner answer the question using only the description? Choose an answer to reveal
            the graphs or select Test a description to try your own.
          </p>
          <p>
            Line Reader is a small classifier trained on 100 synthetic English descriptions. The
            agent extracts stated clues and checks them against the teacher’s points. It reads each
            suggested edit again before offering it for approval.
          </p>
          <p>
            Use straight lines, coordinate pairs, axis crossings, directions and numerical slopes.
            The reader can miss clues. Unclear wording needs teacher review.
          </p>
          <p>
            {offline
              ? "This file runs the model locally."
              : "The server checks the submitted example."}{" "}
            Approval only changes this preview. Speech uses your browser’s voice service.
          </p>
          <button className="primary" onClick={() => open(null)}>
            <ChartNoAxesCombined />
            Back to the notebook
          </button>
        </div>
      )}
    </Dialog>
  );
  return (
    <SkyContext.Provider value={mode}>
      <div
        ref={focus}
        className={
          "desk state" +
          step +
          " theme" +
          mode +
          (lab || (!reading && !editing) ? " analysis" : "") +
          (prefs[0] ? " large" : "") +
          (prefs[1] ? " contrast" : "") +
          (prefs[2] ? " still" : "")
        }
      >
        <Sky mode={mode} />
        <button
          className="skip"
          onClick={() => focus.current?.querySelector<HTMLElement>("main h1")?.focus()}
        >
          Skip to content
        </button>
        <div className="wrap">
          <header>
            <Brand />
            <nav aria-label="Workspace">
              <button aria-current={puzzle ? "page" : undefined} onClick={restart}>
                Puzzle
              </button>
              <button
                aria-current={route === "agent" ? "page" : undefined}
                onClick={() => {
                  if (!editing) edit();
                }}
              >
                Test a description
              </button>
              <a aria-current={lab ? "page" : undefined} href="#proof">
                Proof lab
              </a>
            </nav>
            {settings}
          </header>
          {lab ? (
            <ProofLab start={7} seed={seed} />
          ) : reading ? (
            <main className="learner">
              <section className="copy" aria-label={preview ? "Learner preview" : "Learner view"}>
                <div className="intro">
                  <span className="role">
                    <BookOpen />
                    {preview
                      ? revised && s.report?.repair
                        ? "Revised · Learner preview"
                        : "Original · Learner preview"
                      : "Learner view"}
                  </span>
                  {question === questions[0] ? (
                    <Title a="What’s the" b="slope?" />
                  ) : (
                    <Title a="Does it rise" b="or fall?" />
                  )}
                  {preview && s.report?.repair && (
                    <div className="seg" role="group" aria-label="Compare the learner descriptions">
                      <button aria-pressed={!revised} onClick={() => revise(false)}>
                        Original
                      </button>
                      <button aria-pressed={revised} onClick={() => revise(true)}>
                        Revised
                      </button>
                    </div>
                  )}
                  <p className="story" aria-live="polite">
                    {description}
                  </p>
                  <Voice key={String(!!modal)} text={description} question={question} />
                </div>
                <div className="details">
                  {puzzle ? (
                    <>
                      <p id="prompt" className="prompt">
                        Choose using only the description.
                      </p>
                      <div className="answers" role="group" aria-labelledby="prompt">
                        {["2", "3", "Can’t tell"].map((a, i) => (
                          <button
                            key={a}
                            aria-label={a}
                            onClick={() => {
                              act({ type: "open", input: sample(), choice: a });
                              navigate("agent");
                            }}
                          >
                            <span className="letter" aria-hidden="true">
                              {"ABC"[i]}
                            </span>
                            <span className={i === 2 ? "unsure" : "number"}>{a}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <div className="actions">
                      <button className="primary" onClick={() => act({ type: "revoke" })}>
                        <PencilLine />
                        Return to review
                      </button>
                      <button
                        className="plain"
                        onClick={() => {
                          act({ type: "revoke" });
                          act({ type: "report" });
                        }}
                      >
                        <Undo2 />
                        Undo approval
                      </button>
                    </div>
                  )}
                </div>
              </section>
              <Notebook still={prefs[2]} />
            </main>
          ) : s.stage === "checking" && !s.pendingClues && (s.returnReview || s.choice) ? (
            <Waiting s={s} />
          ) : full || s.pendingClues ? (
            <Review s={s} act={act} still={prefs[2]} />
          ) : (
            <Editor s={s} act={act} still={prefs[2]} />
          )}
          <footer>
            <div className="lights" role="group" aria-label="Scene lighting">
              {skies.map((name, i) => (
                <button
                  key={name}
                  title={name}
                  aria-label={name}
                  aria-pressed={mode === i}
                  onClick={() => setMode(i)}
                >
                  <i aria-hidden="true" />
                  <span>{name}</span>
                </button>
              ))}
            </div>
            {offline && <span className="offline">Offline model</span>}
            <div className="footLinks">
              {lab && full && (
                <button className="plain" onClick={() => navigate("agent")}>
                  <Undo2 />
                  Return to review
                </button>
              )}
              {!puzzle && (
                <button className="plain restart" onClick={restart}>
                  <RotateCcw />
                  {lab ? "Back to puzzle" : "Restart"}
                </button>
              )}
              <button
                className="plain"
                aria-haspopup="dialog"
                onClick={() => open("About this project")}
              >
                <Info />
                <span>
                  About<span className="full"> this project</span>
                </span>
              </button>
            </div>
          </footer>
        </div>
        {dialog}
      </div>
    </SkyContext.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
