import { useEffect, useRef, createContext } from "react";

export const skies = ["Moonrise", "Aurora", "Ember"] as const;
export const SkyContext = createContext(0);
const colors = [
  ["#080e25", "#212653", "#55487e", "#d58485", "#ffcc93", "#2e2853", "#121839", "#ffe2ac"],
  ["#031720", "#0c3148", "#147078", "#39a593", "#c6ffc0", "#164053", "#072332", "#f7ffe3"],
  ["#170f26", "#421e3b", "#984654", "#e77d57", "#ffda9e", "#572841", "#27162d", "#ffedb6"],
];
function paint(canvas: HTMLCanvasElement, mode: number) {
  const dpr = Math.min(devicePixelRatio || 1, 2),
    w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const c = canvas.getContext("2d");
  if (!c) return;
  c.scale(dpr, dpr);
  let seed = 9145;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const [top, mid, blue, warm, light, ridge, ink, gold] = colors[mode];
  const mobile = w <= 850,
    horizon = h * (mobile ? 0.78 : 0.73),
    cx = w * (mobile ? 0.6 : 0.765);
  const gradient = c.createLinearGradient(0, 0, 0, horizon);
  [top, mid, blue, warm, light].forEach((k, i) =>
    gradient.addColorStop([0, 0.38, 0.67, 0.9, 1][i], k),
  );
  c.fillStyle = gradient;
  c.fillRect(0, 0, w, h);
  const haze = (x: number, y: number, rx: number, ry: number, color: string) => {
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color);
    g.addColorStop(1, color.slice(0, 7) + "00");
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  };
  haze(cx, h * 0.63, w * 0.33, h * 0.31, light + "7a");
  // Broken veils of light set behind the stars.
  for (let i = 0; i < 360; i++) {
    const x = random(),
      y = 0.45 - 0.34 * x + Math.sin(x * 8) * 0.069 + (random() - 0.5) * 0.22;
    haze(
      x * w,
      y * h,
      w * (0.02 + random() * 0.12),
      h * (0.015 + random() * 0.075),
      i % 4 === 0 ? warm + "09" : blue + "12",
    );
  }
  if (mode === 1)
    for (let i = 0; i < 430; i++) {
      const x = (w * i) / 430;
      haze(
        x,
        h * (0.29 + 0.089 * Math.cos(i * 0.038) + 0.072 * Math.cos(i * 0.016)),
        w * 0.009,
        h * (0.12 + random() * 0.23),
        i % 3 === 0 ? "#c5ff9216" : "#4ffed31b",
      );
    }
  for (let i = 0; i < Math.min((w * h) / 780, 2300); i++) {
    const x = random() * w,
      y = random() * h * 0.7,
      r = 0.15 + Math.pow(random(), 6) * 1.1;
    c.globalAlpha = 0.22 + 0.75 * random();
    c.fillStyle = random() > 0.72 ? gold : "#ebfaff";
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
    if (r > 1.07) {
      haze(x, y, 10, 10, gold + "50");
      c.fillRect(x - 0.4, y - r * 3, 0.8, r * 6);
      c.fillRect(x - r * 2.2, y - 0.4, r * 4.4, 0.8);
    }
  }
  c.globalAlpha = 1;
  // Crescent and halo.
  const moonX = w * (mobile ? 0.87 : 0.89),
    moonY = h * (mobile ? 0.43 : 0.216),
    rad = Math.min(w * 0.036, h * 0.055);
  haze(moonX, moonY, rad * 3.5, rad * 3.5, gold + "46");
  c.save();
  c.translate(moonX, moonY);
  c.rotate(-0.5);
  c.beginPath();
  c.arc(0, 0, rad, -Math.acos(0.34), Math.acos(0.34), true);
  c.arc(rad * 0.68, 0, rad, Math.PI - Math.acos(0.34), Math.PI + Math.acos(0.34));
  c.closePath();
  c.fillStyle = gold;
  c.fill();
  c.restore();
  // Distant serrated peaks, with smaller and darker foreground firs.
  for (let layer = 0; layer < 5; layer++) {
    const path = new Path2D();
    path.moveTo(0, h);
    let noise = 0;
    for (let i = 0; i <= 800; i++) {
      const t = i / 800,
        x = t * w;
      noise = noise * 0.94 + (random() - 0.5) * 0.011;
      const y =
        horizon +
        h *
          (layer * 0.038 -
            0.128 +
            0.047 * Math.sin(t * 17 + layer * 12) +
            0.016 * Math.sin(t * 40 + layer * 4) +
            0.012 * Math.sin(t * 77) +
            noise -
            0.132 * Math.pow(1 - t, 5) -
            0.139 * Math.pow(t, 7));
      path.lineTo(x, y);
      if (layer >= 2 && random() < 0.52) {
        const b = (0.008 + random() ** 3 * 0.042) * h * (layer - 1) * 0.51;
        for (let k = 0; k < 4; k++) {
          path.lineTo(x - b * (0.17 - k * 0.033), y - b * (0.22 * k));
          path.lineTo(x - b * 0.025, y - b * (0.22 * k + 0.32));
        }
        path.lineTo(x, y - b);
        path.lineTo(x + 0.16 * b, y);
      }
    }
    path.lineTo(w, h);
    path.closePath();
    c.fillStyle = [ridge + "45", ridge + "85", ridge + "bd", ink + "ed", top][layer];
    c.fill(path);
    if (layer < 3) haze(cx, horizon + 0.02 * h, w * 0.46, h * 0.11, warm + "5f");
  }
  const water = c.createLinearGradient(0, horizon, 0, h);
  water.addColorStop(0, ink);
  water.addColorStop(0.42, top);
  water.addColorStop(1, "#060918");
  c.fillStyle = water;
  c.fillRect(0, horizon, w, h - horizon);
  haze(cx, horizon, w * 0.21, h * 0.22, warm + "50");
  for (let j = 0; j < 900; j++) {
    const x = (random() + random() - 1) * w * 0.4 + cx,
      y = random();
    c.fillStyle = j % 3 === 0 ? gold + "33" : light + "18";
    c.fillRect(x, horizon + y * y * h * 0.223, random() * (8 + 28 * y), 0.25 + random() * 0.8);
  }
  const shade = c.createLinearGradient(0, 0, mobile ? 0 : w, mobile ? h : 0);
  shade.addColorStop(0, top + "fa");
  shade.addColorStop(mobile ? 0.28 : 0.3, top + "ed");
  shade.addColorStop(mobile ? 0.5 : 0.63, top + "20");
  shade.addColorStop(1, top + "06");
  c.fillStyle = shade;
  c.fillRect(0, 0, w, h);
  const edge = c.createLinearGradient(0, h * 0.73, 0, h);
  edge.addColorStop(0, "#060a1900");
  edge.addColorStop(1, "#050918ec");
  c.fillStyle = edge;
  c.fillRect(0, h * 0.73, w, h * 0.27);
}
export function Sky({ mode }: { mode: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const draw = () => paint(canvas, mode);
    draw();
    const resize = new ResizeObserver(draw);
    resize.observe(canvas);
    return () => resize.disconnect();
  }, [mode]);
  return <canvas className="sky" aria-hidden="true" ref={ref} />;
}
