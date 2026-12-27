import { useLayoutEffect, useRef, useState, useContext } from "react";
import { Rotate3D, RotateCcw, Feather } from "lucide-react";
import { SkyContext } from "./Sky";
import { Mascot } from "./Artwork";
import { mountStudio } from "./scene.js";

export function Notebook({ still }: { still: boolean }) {
  const mode = useContext(SkyContext);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof mountStudio> | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const [fallback, setFallback] = useState(0);
  const [landed, land] = useState(false);
  useLayoutEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const lost = () => setFallback((n) => Math.min(2, n + 1));
    el.addEventListener("webglcontextlost", lost);
    land(false);
    try {
      scene.current = mountStudio(el, mode, still, !!fallback);
    } catch {
      lost();
    }
    return () => {
      el.removeEventListener("webglcontextlost", lost);
      scene.current?.dispose();
      scene.current = null;
    };
  }, [mode, still, fallback]);
  function fly() {
    scene.current?.fly();
    if (still) land((v) => !v);
  }
  return (
    <div className="studio" role="group" aria-label="Pop-up notebook">
      <div className="diorama">
        <svg aria-hidden="true" className="stars" viewBox="0 0 620 500">
          <path
            d="M82 288C-28 101 315 7 500 104Q574 143 560 213"
            stroke="#ffe0a1"
            opacity=".55"
            strokeDasharray="2 7"
            fill="none"
          />
          {[
            [94, 183],
            [188, 123],
            [255, 78],
            [418, 123],
            [520, 210],
            [153, 241],
            [477, 70],
            [355, 95],
            [550, 169],
            [146, 151],
            [293, 134],
            [434, 189],
          ].map(([x, y], i) => (
            <path
              key={i}
              transform={"translate(" + x + " " + y + ") scale(" + (i % 3 === 0 ? 1 : 0.52) + ")"}
              style={{ animationDelay: -0.81 * i + "s" }}
              d="M0-11Q1-1 8 0Q1 1 0 11Q-1 1-8 0Q-1-1 0-11"
              fill="#ffebba"
            />
          ))}
        </svg>
        {fallback === 2 ? (
          <div className="crane">
            <Mascot />
          </div>
        ) : (
          <>
            <canvas key={fallback} ref={canvas} aria-hidden="true" />
            <button
              className="rotateModel"
              onClick={(e) => {
                if (e.detail === 0) fly();
              }}
              aria-label="Turn the book with arrow keys. Press Enter to move the crane."
              onKeyDown={(e) => {
                const keys: Record<string, number[]> = {
                  ArrowRight: [0.19, 0],
                  ArrowLeft: [-0.19, 0],
                  ArrowUp: [0, -0.055],
                  ArrowDown: [0, 0.055],
                };
                if (keys[e.key]) {
                  e.preventDefault();
                  scene.current?.rotate(keys[e.key][0], keys[e.key][1]);
                }
              }}
              onPointerDown={(e) => {
                if (e.button !== 0 || !e.isPrimary) return;
                drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (!d || e.pointerId !== d.id) return;
                const dx = e.clientX - d.x,
                  dy = e.clientY - d.y;
                if (!d.moved && Math.hypot(dx, dy) < 5) return;
                scene.current?.rotate(dx * 0.006, dy * 0.0025);
                d.x = e.clientX;
                d.y = e.clientY;
                d.moved = true;
              }}
              onPointerUp={(e) => {
                if (drag.current?.id === e.pointerId && !drag.current.moved) fly();
                drag.current = null;
              }}
              onLostPointerCapture={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
            />
          </>
        )}
      </div>
      {fallback < 2 && (
        <div className="turn">
          <button title="Turn the book" onClick={() => scene.current?.turn()}>
            <Rotate3D />
            Turn book
          </button>
          <button onClick={fly}>
            <Feather />
            {still ? (landed ? "Lift crane" : "Land crane") : "Fly crane"}
          </button>
          <button
            aria-label="Reset view"
            title="Reset view"
            onClick={() => {
              scene.current?.reset();
              land(false);
            }}
          >
            <RotateCcw />
          </button>
        </div>
      )}
    </div>
  );
}
