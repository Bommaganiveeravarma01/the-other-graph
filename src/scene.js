import * as T from "three";

// A pop-up atlas. The same folded surfaces, camera and pivots drive the WebGL
// renderer and a low-power projected-triangle fallback. No quiz data enters it.
const V = (...xyz) => new T.Vector3(...xyz);
const mix = (a, b, t) => new T.Color(a).lerp(new T.Color(b), t);
const span = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const tau = 2 * Math.PI;
const palettes = [
  [
    "#111c45",
    "#284980",
    "#608db5",
    "#b5eaf5",
    "#fdd693",
    "#f2a554",
    "#ab4324",
    "#d85336",
    "#194662",
    "#317978",
  ],
  [
    "#06313c",
    "#086065",
    "#40a28e",
    "#c1ffe7",
    "#daffda",
    "#6feada",
    "#16807d",
    "#e69c53",
    "#0c5350",
    "#5fc195",
  ],
  [
    "#321831",
    "#803648",
    "#db7370",
    "#fcd4b1",
    "#ffda88",
    "#f48949",
    "#ae321d",
    "#c04241",
    "#5c293c",
    "#ab674e",
  ],
];
function batch(parent) {
  const pos = [],
    color = [];
  function tri(a, b, c, ca, cb = ca, cc = ca) {
    pos.push(...a, ...b, ...c);
    for (const m of [ca, cb, cc]) {
      const v = new T.Color(m);
      color.push(v.r, v.g, v.b);
    }
  }
  function quad(a, b, c, d, A, B = A, C = A, D = A) {
    tri(a, b, c, A, B, C);
    tri(c, d, a, C, D, A);
  }
  function line(p, q, width, c) {
    const dir = V(...q)
      .sub(V(...p))
      .normalize();
    const n = dir
      .clone()
      .cross(Math.abs(dir.y) > 0.92 ? V(1, 0, 0) : V(0, 1, 0))
      .normalize()
      .multiplyScalar(width / 2);
    const k = dir.clone().cross(n);
    const edge = (p, n, f) =>
      V(...p)
        .addScaledVector(n, f)
        .toArray();
    for (const normal of [n, k])
      quad(edge(p, normal, 1), edge(p, normal, -1), edge(q, normal, -1), edge(q, normal, 1), c);
  }
  function finish() {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(color, 3));
    const mesh = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true }),
    );
    parent.add(mesh);
  }
  return { tri, quad, line, finish };
}
function group(parent, x = 0, y = 0, z = 0) {
  const node = new T.Group();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}
function atlas(root, pal) {
  const [cover, shadow, slate, snow, gold, amber, bronze, ribbon, pine, leaf] = pal;
  const { tri, quad, line, finish } = batch(root);
  let seed = 812;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const H = (x) =>
    0.12 +
    0.43 * Math.pow(Math.max(0, Math.sin((Math.PI * Math.abs(x)) / 4.15)), 0.72) +
    0.047 * Math.abs(x);
  const dot = (x, z, h = 0) => [x, H(x) + 0.005 + h, z];
  const page = (x, z, t = 1) => [x, H(x) * t - 0.19 * (1 - t), z];
  const track = (fn, size, color, n = 36) => {
    let prev = fn(0);
    for (let j = 1; j <= n; j++) {
      const next = fn(j / n);
      line(prev, next, size, color);
      prev = next;
    }
  };
  const W = 3.75,
    L = 2.45;
  for (const s of [-1, 1]) {
    const x = s * (W + 0.16),
      z = L + 0.14;
    // Clothbound boards with twin brass edge inlays.
    for (const k of [-1, 1]) {
      const d = k * z;
      quad([0, -0.18, d], [x, -0.18, d], [x, -0.42, d], [0, -0.42, d], shadow, cover, cover, cover);
      for (const y of [-0.209, -0.382]) line([0, y, d], [x, y, d], 0.019, gold);
      quad([x, -0.18, d], [x, -0.18, 0], [x, -0.42, 0], [x, -0.42, d], cover, shadow, cover, cover);
      line([x, -0.225, 0], [x, -0.225, d], 0.02, amber);
      quad(
        [x, -0.17, d],
        [x - 0.33 * s, -0.17, d],
        [x - 0.33 * s, -0.415, d],
        [x, -0.415, d],
        gold,
        amber,
        bronze,
        gold,
      );
      quad(
        [x, -0.17, d],
        [x, -0.17, d - k * 0.36],
        [x, -0.415, d - k * 0.36],
        [x, -0.415, d],
        amber,
        gold,
        bronze,
        amber,
      );
    }
    quad(
      [0, -0.185, -z],
      [x, -0.185, -z],
      [x, -0.185, z],
      [0, -0.185, z],
      cover,
      shadow,
      cover,
      cover,
    );
    quad([0, -0.42, -z], [x, -0.42, -z], [x, -0.42, z], [0, -0.42, z], cover);
    for (let k = 0; k < 20; k++) {
      const t = k / 20,
        t1 = (k + 1) / 20;
      const shade = mix("#996b45", "#ffe9b8", 0.4 + rand() * 0.58);
      const shade2 = mix(shade, "#704326", 0.42 + rand() * 0.3);
      const w = s * (W - 0.13 * Math.sin(t * Math.PI) + 0.012 * rand()),
        w1 = s * (W - 0.13 * Math.sin(t1 * Math.PI) + 0.012 * rand());
      quad(
        page(w, -L, t),
        page(w, L, t),
        page(w1, L, t1),
        page(w1, -L, t1),
        shade2,
        shade2,
        shade,
        shade,
      );
      for (const side of [-L, L]) {
        for (let j = 0; j < 24; j++) {
          const a = j / 24,
            b = (j + 1) / 24;
          quad(
            page(a * w, side, t),
            page(b * w, side, t),
            page(b * w1, side, t1),
            page(a * w1, side, t1),
            shade2,
            shade2,
            shade,
            shade,
          );
        }
      }
    }
    const pageColor = (t) =>
      mix("#b68658", "#fff3cf", 0.12 + 0.87 * (1 - Math.exp(-t * 16)) - 0.18 * t * t);
    for (let j = 0; j < 72; j++) {
      const l = j / 72,
        r = (j + 1) / 72,
        a = l * W * s,
        b = r * W * s;
      const ca = pageColor(l),
        cb = pageColor(r);
      quad(page(a, -L), page(b, -L), page(b, L), page(a, L), ca, cb, cb, ca);
    }
    for (let x = 0.25; x < W - 0.12; x += 0.222)
      line(dot(s * x, -L + 0.13), dot(s * x, L - 0.13), 0.009, "#cab899");
    for (let z = -2.22; z < 2.36; z += 0.222)
      track((t) => dot((0.2 + t * 3.37) * s, z), 0.009, "#ccbb9c", 20);
    track((t) => dot(s * (0.2 + t * 3.37), L - 0.18, 0.005), 0.018, "#ae8146");
    line(dot(s * 3.56, -L + 0.15, 0.01), dot(s * 3.56, L - 0.15, 0.01), 0.018, "#b08b55");
    // Atlas registration marks and calligraphic hatching.
    for (let j = 0; j < 9; j++) {
      const len = 0.36 + rand() * 0.69,
        z = 1.17 + j * 0.097;
      track(
        (t) => dot(s * (0.57 + t * len), z + 0.018 * Math.sin(t * 23 + j), 0.025),
        0.014,
        "#997653",
        14,
      );
    }
    for (const radius of [0.37, 0.45, 0.5])
      track(
        (t) => dot(s * 2.71 + radius * Math.cos(t * tau), 1.55 + radius * Math.sin(t * tau), 0.022),
        0.014,
        "#af8144",
        52,
      );
    for (let j = 0; j < 8; j++) {
      const a = (tau * j) / 8,
        tip = dot(s * 2.71 + 0.56 * Math.cos(a), 1.55 + 0.56 * Math.sin(a), 0.026);
      for (const f of [-1, 1])
        tri(
          tip,
          dot(s * 2.71, 1.55, 0.026),
          dot(
            s * 2.71 + 0.08 * Math.cos(a + f * 1.57),
            1.55 + 0.08 * Math.sin(a + f * 1.57),
            0.026,
          ),
          f > 0 ? "#a06936" : "#e1ac61",
        );
    }
  }
  // Silk bookmark hanging from the gutter.
  const silk = [
    [0.09, 0.25, 0.52],
    [0.17, 0.29, 1.32],
    [0.32, 0.345, 2.05],
    [0.36, 0.34, 2.45],
    [0.39, 0.23, 2.64],
    [0.44, -0.21, 2.83],
    [0.56, -0.47, 3.27],
  ];
  for (let i = 1; i < silk.length; i++) {
    const a = silk[i - 1],
      b = silk[i];
    const side = (p, w) => [p[0] + w, p[1] + w * 0.22, p[2]];
    quad(
      side(a, -0.15),
      side(a, 0.15),
      side(b, 0.15),
      side(b, -0.15),
      ribbon,
      "#a4292a",
      ribbon,
      "#f47649",
    );
    if (i === silk.length - 1)
      for (const k of [-1, 1])
        tri(b, side(b, k * 0.15), [b[0] + 0.18 * k, b[1] - 0.08, b[2] + 0.22], ribbon);
  }
  // A miniature folded mountain range rising directly out of the printed map.
  function peak(x, z, w, h, shade) {
    const foot = [x - w, 0.38, z + 0.22],
      right = [x + w, 0.37, z + 0.06],
      top = [x, h, z - 0.11],
      near = [x - w * 0.24, 0.34, z + 0.61],
      east = [x + w * 0.46, 0.34, z + 0.52];
    const ring = [
      foot,
      near,
      east,
      right,
      [x + w * 0.4, 0.43, z - 0.5],
      [x - w * 0.4, 0.43, z - 0.5],
      foot,
    ];
    const faces = [mix(slate, snow, 0.28), slate, shadow, shadow, slate, shadow];
    for (let i = 0; i < 6; i++) {
      const a = ring[i],
        b = ring[i + 1],
        color = mix(faces[i], cover, shade);
      tri(
        top,
        a,
        b,
        mix(color, gold, i === 0 ? 0.28 : 0.1),
        mix(cover, color, 0.42),
        mix(cover, color, 0.47),
      );
      const edge = [
        span(top, a, 0.23),
        span(top, span(a, b, 0.2), 0.35),
        span(top, span(a, b, 0.41), 0.17),
        span(top, span(a, b, 0.67), 0.33),
        span(top, b, 0.23),
      ];
      for (let j = 1; j < edge.length; j++) {
        tri(
          [top[0], top[1] + 0.008, top[2] + 0.012],
          edge[j - 1].map((v, k) => v + (k === 2 ? 0.018 : 0)),
          edge[j].map((v, k) => v + (k === 2 ? 0.018 : 0)),
          i === 0 ? "#fff3cf" : i === 1 ? snow : slate,
        );
      }
    }
    line(top, foot, 0.023, gold);
  }
  peak(-2.09, -1.48, 1.29, 1.9, 0.18);
  peak(0.15, -1.6, 1.63, 2.52, 0.16);
  peak(2.28, -1.41, 1.22, 2.05, 0.2);
  peak(-1.34, -0.83, 1.51, 2.92, 0.02);
  peak(1.31, -0.94, 1.65, 2.32, 0.04);
  // Folded firs, light on one side and deep ink on the other.
  function tree(x, z, h) {
    const y = H(x),
      w = h * 0.245;
    const dark = mix(pine, cover, 0.4 + rand() * 0.44),
      mid = mix(pine, leaf, rand() * 0.8);
    line([x, y, z], [x, y + h * 0.45, z], 0.048, "#70452b");
    for (let j = 0; j < 4; j++) {
      const r = w * (1 - j * 0.16),
        top = [x, y + h * (0.54 + j * 0.157), z],
        base = y + h * (0.115 + 0.18 * j);
      const front = [x, base - 0.03, z + r * 0.64],
        l = [x - r, base, z],
        q = [x + r, base, z];
      tri(top, l, front, leaf, dark, mid);
      tri(top, front, q, mid, dark, cover);
      tri(top, l, [x, base, z - r * 0.5], mid);
      tri(top, [x, base, z - r * 0.5], q, dark);
      if (j === 3) line(l, top, 0.011, gold);
    }
  }
  for (let j = 0; j < 62; j++) {
    const x = rand() * 6.63 - 3.315,
      z = rand() * 0.99 - 0.48;
    if (Math.abs(x) < 0.49) continue;
    tree(x, z, 0.26 + rand() * 0.54);
  }
  for (const [x, z, h] of [
    [-2.96, 0.55, 1.52],
    [-2.38, 0.83, 0.95],
    [-1.86, 0.48, 1.31],
    [2.35, 0.43, 1.48],
    [2.88, 0.79, 0.81],
    [3.17, 0.13, 1.12],
    [1.71, 0.47, 0.74],
    [-0.82, 0.58, 0.51],
  ])
    tree(x, z, h);
  // A tiny brass orrery arch surrounding the paper bird.
  const arc = (a) => [3.02 * Math.cos(a), 0.63 + 3.15 * Math.sin(a), -1.84];
  track((t) => arc(t * Math.PI), 0.019, gold, 120);
  for (let j = 0; j <= 84; j++) {
    const t = (Math.PI * j) / 84,
      a = arc(t),
      r = j % 7 === 0 ? 0.14 : 0.054;
    line(
      a,
      [a[0] + r * Math.cos(t), a[1] + r * Math.sin(t), a[2]],
      j % 7 === 0 ? 0.028 : 0.013,
      gold,
    );
  }
  finish();
}
function origami(bird, pal) {
  const [, , , , gold, amber, bronze] = pal;
  const white = "#fff9db",
    glow = mix(gold, white, 0.5);
  const { tri, line, finish } = batch(bird);
  const breast = [-0.64, 0.02, 0.08],
    chest = [-0.16, -0.48, 0],
    tail = [1.73, 0.53, 0],
    spine = [0.42, 0.02, 0],
    mid = [-0.18, 0.24, 0];
  const head = [-1.24, 0.96, 0.06],
    beak = [-1.81, 0.58, 0.04];
  for (const s of [-1, 1]) {
    const shoulder = [-0.27, -0.09, 0.39 * s],
      hip = [0.49, -0.09, 0.24 * s],
      knee = [-1.18, 0.71, 0.095 * s];
    tri(breast, chest, shoulder, glow, bronze, amber);
    tri(shoulder, chest, hip, white, amber, glow);
    tri(mid, shoulder, breast, gold, amber, white);
    tri(mid, hip, shoulder, white, glow, amber);
    tri(spine, mid, hip, amber, white, gold);
    tri(breast, shoulder, head, gold, bronze, white);
    tri(breast, knee, head, white, amber, gold);
    tri(knee, head, beak, bronze, gold, white);
    tri(hip, tail, chest, amber, gold, bronze);
    tri(hip, spine, tail, gold, white, white);
    line(head, beak, 0.021, white);
    line(head, breast, 0.018, white);
    line(tail, hip, 0.017, white);
  }
  finish();
  return [-1, 1].map((s) => {
    const fold = group(bird, 0, 0, s * 0.13),
      { tri, line, finish } = batch(fold);
    const a = [-0.55, 0.03, 0.13 * s],
      b = [0.47, -0.07, 0.07 * s],
      c = [0.11, 0.08, 0.33 * s],
      elbow = [0.34, 0.26, 1.13 * s],
      tip = [s === 1 ? 1.46 : -0.48, 0.4, 2.25 * s],
      d = [0.81, 0.16, 1.05 * s];
    tri(a, c, tip, glow, gold, white);
    tri(c, tip, elbow, amber, glow, white);
    tri(c, b, elbow, bronze, amber, gold);
    tri(elbow, d, tip, glow, amber, white);
    tri(b, d, elbow, gold, bronze, amber);
    line(a, tip, 0.021, white);
    line(tip, d, 0.018, white);
    line(c, tip, 0.012, gold);
    finish();
    return fold;
  });
}
// Canvas fallback projects the actual mesh if a GPU context isn't available.
function fallback(canvas, scene, cam) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const p = V(),
    m = new T.Matrix4(),
    view = new T.Matrix4(),
    rgb = new T.Color();
  return () => {
    scene.updateMatrixWorld();
    cam.updateMatrixWorld();
    view.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const faces = [],
      w = canvas.width / 2,
      h = canvas.height / 2;
    ctx.clearRect(0, 0, w * 2, h * 2);
    scene.traverse((o) => {
      if (!o.isMesh) return;
      m.multiplyMatrices(view, o.matrixWorld);
      const { position, color } = o.geometry.attributes;
      for (let i = 0; i < position.count; i += 3) {
        const a = [],
          v = [0, 0, 0];
        let depth = 0;
        for (let j = i; j < i + 3; j++) {
          p.fromBufferAttribute(position, j).applyMatrix4(m);
          a.push(w * (1 + p.x), h * (1 - p.y));
          depth += p.z;
          for (let k = 0; k < 3; k++) v[k] += color.array[j * 3 + k] / 3;
        }
        faces.push([depth, a, rgb.setRGB(...v).getStyle()]);
      }
    });
    faces.sort((a, b) => b[0] - a[0]);
    ctx.lineWidth = 0.6;
    for (const [, a, c] of faces) {
      ctx.fillStyle = ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(a[2], a[3]);
      ctx.lineTo(a[4], a[5]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  };
}
export function makeModel(mode) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(26.6, 1.07, 0.1, 80);
  const root = group(scene),
    bird = group(root, 0, 3.64, 0.55);
  camera.position.set(0, 10.8, 18.65);
  camera.lookAt(0, 1.47, 0);
  atlas(root, palettes[mode]);
  const wings = origami(bird, palettes[mode]);
  function pose(az, pitch, t, landed) {
    const arc = t * tau;
    const lift = Math.sin(t * Math.PI);
    root.rotation.set(pitch, az, 0, "YXZ");
    const extraTilt = Math.abs(pitch - 0.015);
    const zoom = 1 - 0.1 * Math.max(0, Math.abs(az) - 0.2) - extraTilt * 0.45;
    root.scale.setScalar(zoom);
    root.position.y = 1.47 * (1 - zoom);
    bird.position.set(
      -0.1 - Math.sin(arc) * 1.67,
      landed ? 1.17 : 3.67 + 0.36 * lift + 0.26 * Math.sin(arc * 2),
      landed ? 1 : 0.49 + 1.12 * lift,
    );
    bird.rotation.set(0.05, 0.51 + lift * 0.44, 0.08 + 0.14 * Math.sin(arc));
    bird.scale.setScalar(landed ? 0.69 : 1 - 0.12 * lift);
    const wing = Math.sin(arc * 4) * lift * 0.61;
    wings[0].rotation.x = 0.63 + wing;
    wings[1].rotation.x = -0.92 - wing;
  }
  return { scene, camera, pose };
}
export function mountStudio(canvas, mode, still, forceCanvas = false) {
  const { scene, camera, pose } = makeModel(mode);
  const gl =
    !forceCanvas &&
    canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "low-power" });
  const renderer = gl
    ? new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
    : null;
  const render = renderer ? () => renderer.render(scene, camera) : fallback(canvas, scene, camera);
  let az = -0.19,
    pitch = 0.015,
    frame = 0,
    flight = 0,
    landed = false;
  function draw(now = performance.now()) {
    frame = 0;
    const t = flight ? Math.min(1, (now - flight) / 2800) : 0;
    pose(az, pitch, t, landed);
    render();
    if (flight && t < 1) frame = requestAnimationFrame(draw);
    else flight = 0;
  }
  const invalidate = () => {
    if (!frame) frame = requestAnimationFrame(draw);
  };
  function size() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (renderer) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
    } else {
      canvas.width = w * ratio;
      canvas.height = h * ratio;
    }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    invalidate();
  }
  const ro = new ResizeObserver(size);
  ro.observe(canvas);
  size();
  return {
    rotate(x, y) {
      az = Math.max(-1.08, Math.min(1.08, az + x));
      pitch = Math.max(-0.16, Math.min(0.17, pitch + y));
      invalidate();
    },
    turn() {
      az = az > 0.79 ? -0.84 : az + 0.29;
      invalidate();
    },
    reset() {
      az = -0.19;
      pitch = 0.015;
      flight = 0;
      landed = false;
      invalidate();
    },
    fly() {
      if (still) landed = !landed;
      else flight = performance.now();
      invalidate();
    },
    dispose() {
      ro.disconnect();
      cancelAnimationFrame(frame);
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
      renderer?.dispose();
    },
  };
}
