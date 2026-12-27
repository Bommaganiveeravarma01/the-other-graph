import { useState, useRef, useMemo, useEffect, useId } from "react";
import type { PointerEvent } from "react";
import { Layers2, PanelsLeftBottom, TriangleRight, Focus, MoveVertical } from "lucide-react";
import type { Proof, Line } from "../server/proof";
import { valueAt } from "../server/proof";
import { ruler, say } from "./ruler";
const label = (s: string) => s.replaceAll("-", "−");
function eq(line: Line) {
  const m = line.slope,
    b = line.intercept;
  if (m === "0") return "y = " + label(b);
  return (
    "y = " +
    (m === "1" ? "" : m === "-1" ? "−" : m.includes("/") ? "(" + label(m) + ")" : label(m)) +
    "x" +
    (b === "0" ? "" : b.startsWith("-") ? " − " + b.slice(1) : " + " + b)
  );
}
const inks = ["#72e5ff", "#ffb274", "#9bffcc"];
function Mark({ i, x, y, big = false }: { i: number; x: number; y: number; big?: boolean }) {
  return (
    <g
      transform={"translate(" + x + " " + y + ") scale(" + (big ? 1.32 : 1) + ")"}
      fill={inks[i]}
      stroke="#091327"
      strokeWidth="1.8"
    >
      {i === 1 ? (
        <path d="M0 -9L9 0 0 9 -9 0Z" />
      ) : i === 2 ? (
        <rect x="-7" y="-7" width="14" height="14" rx="2" />
      ) : (
        <circle r="7" />
      )}
    </g>
  );
}
type Props = {
  proof: Proof;
  spread?: boolean;
  pin?: boolean;
  onInspect?: (x: string) => void;
  choose?: (v: string) => void;
};
export function Tracing({ proof, spread = false, pin = false, onInspect, choose }: Props) {
  const g = useMemo(() => ruler(proof, pin), [proof, pin]);
  const {
    source,
    points,
    lines,
    matching,
    two,
    showSource,
    target,
    marks,
    conflicts,
    left,
    right,
    mid,
    low,
    high,
    X,
    Y,
    steps,
    last,
    joint,
    far,
  } = g;
  const [split, layout] = useState(spread);
  const [position, move] = useState<number | null>(null);
  const [announcement, announce] = useState("");
  const gesture = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const uid = useId();
  const pos = position === null ? (marks[0] ?? far) : Math.min(position, last);
  const nextError = marks.find((m) => m > pos) ?? marks[0];
  const { x, readings, exactGap, overlap, description, units, mismatches } = g.at(pos);
  useEffect(() => {
    layout(spread);
    move(null);
    announce("");
  }, [spread, pin]);
  useEffect(() => {
    onInspect?.(x);
  }, [x, onInspect]);
  const a = X(x),
    heights = readings.map(Y);
  function setPosition(next: number, report = false) {
    move(next);
    announce(report ? g.at(next).description : "");
  }
  function changeLayout(next: boolean) {
    layout(next);
  }
  function pointer(e: PointerEvent<HTMLDivElement>) {
    const drag = gesture.current;
    if (!drag || drag.id !== e.pointerId) return;
    const el = e.currentTarget;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dy) > Math.max(8, Math.abs(dx))) {
      gesture.current = null;
      return;
    }
    if (Math.abs(dx) > 5) drag.moved = true;
    if (e.type === "pointermove" && !drag.moved) return;
    if (split) {
      if (e.type === "pointerup" && !drag.moved) changeLayout(false);
      return;
    }
    const chart = el.querySelector("svg")!.getBoundingClientRect();
    const px = (447 * (e.clientX - chart.left)) / chart.width,
      py = (278 * (e.clientY - chart.top)) / chart.height;
    // A single tap near one of the large source marks chooses it. Dragging
    // always moves just the ruler, even when the drag ends on a source mark.
    if (
      e.type === "pointerup" &&
      !drag.moved &&
      choose &&
      Math.abs(px - X(target[0])) <= Math.max(26, (22 * 447) / chart.width)
    ) {
      const candidates = lines
        .map((line) => valueAt(line, target[0]))
        .sort((u, v) => Math.abs(Y(u) - py) - Math.abs(Y(v) - py));
      if (Math.abs(Y(candidates[0]) - py) <= Math.max(23, (22 * 278) / chart.height)) {
        choose(candidates[0]);
        return;
      }
    }
    setPosition(g.closest(px), e.type === "pointerup");
  }
  const path = (l: Line) => "M67 " + Y(valueAt(l, left)) + "L390 " + Y(valueAt(l, right));
  const isOpen = two && split;
  function sheet(line: Line, i: number) {
    const first = i === 0,
      top = !two || i === 1;
    const muted = pin && matching >= 0 && i !== matching;
    const height = heights[i];
    const deltaBar = heights[1] - heights[0];
    const yAtB = valueAt(line, target[0]);
    const ticks = [left, mid, right];
    return (
      <div key={i} className={"film " + (two ? (first ? "lowerFilm" : "upperFilm") : "singleFilm")}>
        {two && <span className="tabTag">{i + 1}</span>}
        <svg className="chart" viewBox="0 0 447 278" fill="none" focusable="false">
          <g className={first ? "gridInk" : "gridInk duplicate"}>
            <g stroke="#334768" strokeWidth=".85">
              {Array.from({ length: 13 }, (_, j) => (
                <path key={j} d={"M" + (67 + (j * 323) / 12) + " 18v233"} />
              ))}
              {Array.from({ length: 9 }, (_, j) => (
                <path key={j} d={"M45 " + (45 + (j * 190) / 8) + "h369"} />
              ))}
            </g>
            {(low === "0" || low.startsWith("-")) && !high.startsWith("-") && (
              <path d={"M43 " + Y("0") + "h374"} stroke="#a6b7d9" strokeWidth="1.5" />
            )}
            {(left === "0" || left.startsWith("-")) && !right.startsWith("-") && (
              <path d={"M" + X("0") + " 19V250"} stroke="#a6b7d9" strokeWidth="1.5" />
            )}
            <g fill="#dce9ff" textAnchor="middle">
              <text x="30" y="23" fontStyle="italic">
                y
              </text>
              <text x="429" y="267" fontStyle="italic">
                x
              </text>
              {ticks.every((n) => n.length <= 8) &&
                ticks.map((n) => (
                  <text key={n} x={X(n)} y="270">
                    {label(n)}
                  </text>
                ))}
              {low.length <= 5 &&
                high.length <= 5 &&
                [low, high].map((n) => (
                  <text
                    key={n}
                    x="44"
                    textLength={n.length >= 3 ? 39 : undefined}
                    lengthAdjust="spacingAndGlyphs"
                    y={Y(n) + 5}
                    textAnchor="end"
                  >
                    {label(n)}
                  </text>
                ))}
            </g>
            <g transform={"translate(" + a + " 0)"}>
              <rect x={-9} width="18" y="22" height="225" rx="5" fill="#ffcd2e" fillOpacity=".16" />
              <path d="M0 23V248" stroke="#ffe4a6" strokeDasharray="4 4" strokeWidth="1.5" />
              <path d="M-9 10h18L0 23Z" fill="#ffd692" />
            </g>
          </g>
          {pin && matching === i && !isOpen && (
            <path
              d={
                "M" +
                X(points[0][0]) +
                " " +
                Y(points[0][1]) +
                "H" +
                X(points[1][0]) +
                "V" +
                Y(points[1][1]) +
                "Z"
              }
              fill={inks[i]}
              fillOpacity=".075"
              stroke={inks[i]}
              strokeDasharray="5 6"
              strokeWidth="1.6"
            />
          )}
          {showSource && (
            <path
              d={path(source)}
              stroke={inks[2]}
              strokeWidth="3.7"
              strokeDasharray="2 6"
              strokeLinecap="round"
            />
          )}
          <path
            d={path(line)}
            stroke={inks[i]}
            strokeWidth={pin && i === matching ? 5.5 : 4.3}
            opacity={muted ? 0.81 : 1}
            strokeLinecap="round"
            strokeDasharray={i ? "11 8" : undefined}
          />
          {!two && proof.verdict === "sufficient" && (
            <path
              d={
                "M" +
                X(points[0][0]) +
                " " +
                Y(points[0][1]) +
                "H" +
                X(points[1][0]) +
                "V" +
                Y(points[1][1])
              }
              strokeDasharray="4 5"
              strokeWidth={2}
              stroke="#b1c5e5"
            />
          )}
          {(two ? proof.visible : points).map(([u, v], j) => (
            <circle
              key={j}
              cx={X(u)}
              cy={Y(v)}
              r="8"
              stroke="#193c7c"
              strokeWidth={2.7}
              fill="#fff"
            />
          ))}
          {top && two && !isOpen && !overlap && (
            <g
              stroke="#ffe0a6"
              strokeWidth="2.2"
              transform={"translate(" + a + " " + heights[0] + ")"}
            >
              <path d={"M0 0V" + deltaBar + "M-8 0H8M-8 " + deltaBar + "h16"} />
            </g>
          )}
          {pin && two && matching >= 0 && (isOpen ? matching === i : top) && (
            <g
              className="stamp"
              key={matching}
              transform={"translate(" + X(target[0]) + " " + Y(target[1]) + ")"}
            >
              <circle r="16" fill="#ffdc56" stroke="#182b53" strokeWidth="2.3" />
              <circle r="10" fill="white" />
              <Mark i={matching} x={0} y={0} />
            </g>
          )}
          {pin && two && matching !== i && <Mark i={i} x={X(target[0])} y={Y(yAtB)} />}
          {showSource && points.map(([u, v], j) => <Mark key={j} i={2} x={X(u)} y={Y(v)} />)}
          <Mark i={i} x={a} y={height} big={isOpen} />
          {top && two && overlap && !isOpen && (
            <g transform={"translate(" + a + " " + height + ")"}>
              <circle r="13" fill="white" stroke={inks[0]} strokeWidth="4" />
              <Mark i={1} x={0} y={0} />
            </g>
          )}
          {showSource && <Mark i={2} x={a} y={heights[2]} />}
          {two && isOpen && readings[i].length <= 6 && (
            <g
              transform={
                "translate(" +
                (a + (a > 240 ? -1 : 1) * 53) +
                " " +
                (height + (height < 88 ? 23 : -23)) +
                ")"
              }
            >
              <rect
                x="-37"
                y="-20"
                width="74"
                height="40"
                rx="10"
                fill={inks[i]}
                stroke="#091327"
                strokeWidth="2"
              />
              <text
                y="10"
                fill="#091327"
                fontSize={readings[i].length >= 4 ? 18 : 29}
                fontWeight="800"
                textAnchor="middle"
              >
                {label(readings[i])}
              </text>
            </g>
          )}
          {conflicts.map(([u, v], j) => (
            <g key={j} transform={"translate(" + X(u) + " " + Y(v) + ")"} stroke="#ff8f94">
              <path
                d={"M0 0V" + (Y(valueAt(source, u)) - Y(v))}
                strokeDasharray="3 4"
                strokeWidth={2}
              />
              {x === u && (
                <circle
                  className="locateMark"
                  r="15"
                  fill="#55142e"
                  fillOpacity=".75"
                  strokeWidth="2.5"
                />
              )}
              <path d="M-6-6 6 6M-6 6 6-6" strokeLinecap="round" strokeWidth="4" />
            </g>
          ))}
        </svg>
      </div>
    );
  }
  return (
    <section
      className={"traceBook " + (isOpen ? "split " : "")}
      aria-label="Exact graph comparison"
    >
      <div className="bookTop">
        <span className="plateLabel">
          {two ? (pin ? "Check the point" : "Possible lines") : "Source line"}
        </span>
        {two ? (
          <div className="modes" role="group" aria-label="Graph layout">
            <button aria-pressed={!split} onClick={() => changeLayout(false)}>
              <Layers2 />
              Overlay
            </button>
            <button aria-pressed={split} onClick={() => changeLayout(true)}>
              <PanelsLeftBottom />
              Separate
            </button>
          </div>
        ) : (
          <span className="singleEq">
            <TriangleRight />
            {eq(source)}
          </span>
        )}
      </div>
      <div
        className="stage"
        aria-hidden="true"
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={pointer}
        onPointerUp={(e) => {
          pointer(e);
          gesture.current = null;
        }}
        onPointerCancel={() => (gesture.current = null)}
        onLostPointerCapture={() => (gesture.current = null)}
      >
        {lines.map(sheet)}
      </div>
      <div className="probe">
        <label htmlFor={uid}>x = {label(x)}</label>
        <input
          type="range"
          id={uid}
          aria-label="Move the ruler along x"
          aria-valuetext={description}
          aria-describedby={uid + "-guide"}
          min="0"
          max={last}
          value={pos}
          onChange={(e) => setPosition(Number(e.target.value))}
        />
        {marks.length > 0 && (
          <button className="jump" onClick={() => setPosition(nextError, true)}>
            <Focus />
            {marks.length > 1 ? "Next mark" : "Locate"}
          </button>
        )}
        {two && joint >= 0 && (
          <button
            className="jump"
            title={overlap ? "Compare the line heights" : "Show where the two lines meet"}
            onClick={() => {
              changeLayout(false);
              setPosition(overlap ? far : joint, true);
            }}
          >
            {overlap ? <MoveVertical /> : <Focus />}
            {overlap ? "Compare" : "Meet"}
          </button>
        )}
      </div>
      <span className="sr" id={uid + "-guide"}>
        Use arrow keys to move one step, or Home and End to reach either end.{" "}
        {two && joint >= 0 && "Meet finds the shared point. Compare shows the largest gap in view."}
      </span>
      <span role="status" className="sr">
        {announcement}
      </span>
      <div className="graphReadings">
        {(showSource ? [...lines, source] : lines).map((l, i) => (
          <div className={"readline color" + i} key={i}>
            <span className="swatch" aria-hidden="true" />
            <span>
              {two && i < 2 ? "Line " + (i + 1) : "Source"} ·{" "}
              <span aria-hidden="true">{eq(l)}</span>
              <span className="sr">
                {["Solid line, circle", "Dashed line, diamond", "Dotted line, square"][i]}. Slope{" "}
                {say(l.slope)}, y intercept {say(l.intercept)}.
              </span>
            </span>
            <b>y = {label(readings[i])}</b>
          </div>
        ))}
        <p className="gapText">
          {two ? (
            <>
              {overlap ? (
                <strong>Same point at x = {label(x)}</strong>
              ) : (
                <>
                  Vertical gap <strong>{exactGap}</strong> {units}
                </>
              )}
              {" · "}
              {matching < 0
                ? "Neither example matches the source."
                : "Line " + (matching + 1) + " matches the source."}
            </>
          ) : conflicts.length ? (
            mismatches.length ? (
              mismatches.map(({ given, miss }) => (
                <span className="conflictRead" key={given}>
                  Text gives <strong>{label(given)}</strong> · off by {miss}{" "}
                  {miss === "1" ? "unit" : "units"}
                </span>
              ))
            ) : (
              "A cross marks each conflicting point."
            )
          ) : (
            <>
              Source slope <strong>{source.slope}</strong>
            </>
          )}
        </p>
      </div>
    </section>
  );
}
