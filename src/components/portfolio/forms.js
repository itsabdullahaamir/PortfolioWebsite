// The drawings behind the front page. Each form lays the same 313 squares out
// inside a w x h box as [centreX, centreY, size]. Index 0 is the red square;
// `red(t)` moves it while the drawing is at rest.
export const COUNT = 313;

const noise = (i) => {
  const n = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return n - Math.floor(n);
};

// Places items given in grid units into the middle of the box.
function fit(w, h, cols, rows, build) {
  const u = Math.min(w / cols, h / rows);
  const ox = (w - cols * u) / 2;
  const oy = (h - rows * u) / 2;
  const at = ([x, y, s]) => [ox + x * u, oy + y * u, s * u];
  const { red, ink } = build();
  const items = [red(0), ...ink].map(at);
  return { items, red: (t) => at(red(t)) };
}

function crowd(w, h) {
  const cols = Math.max(10, Math.round(Math.sqrt((COUNT * w) / h)));
  const cells = Array.from({ length: COUNT }, (_, i) => [(i % cols) + 0.5, Math.floor(i / cols) + 0.5, 0.6]);
  return fit(w, h, cols, Math.ceil(COUNT / cols), () => ({ red: () => [0.5, 0.5, 0.92], ink: cells.slice(1) }));
}

// Records queue on the left, pass the gap and line up on the right.
function gate(w, h) {
  const ink = [];
  for (let y = 0; y < 24; y++) if (y !== 11 && y !== 12) ink.push([11.5, y + 0.5, 0.94], [12.5, y + 0.5, 0.94]);
  for (let y = 0; y < 12; y++) for (let x = 0; x < 9; x++) ink.push([15.5 + x, y * 2 + 1, 0.62]);
  for (let i = 0; ink.length < COUNT - 1; i++) {
    ink.push([(i % 9) + 0.5 + (noise(i) - 0.5) * 0.6, Math.floor(i / 9) * 1.31 + 0.8 + (noise(i + 400) - 0.5) * 0.7, 0.5]);
  }
  // Runs at the wall, stops against it, backs off.
  const red = (t) => [9.75 + 0.45 * Math.min(1, Math.abs(Math.sin(t * 1.6)) * 1.6), 5.5, 1.5];
  return fit(w, h, 24, 24, () => ({ red, ink }));
}

function register(w, h) {
  const ink = [];
  for (let col = 0; col < 4; col++) {
    for (let y = 0; y < 22; y++) {
      if (col === 1 && y > 7 && y < 12) continue;
      for (let x = 0; x < 4; x++) if (ink.length < COUNT - 1) ink.push([col * 5 + x + 0.5, y + 0.5, 0.62]);
    }
  }
  return fit(w, h, 19, 22, () => ({ red: () => [7, 10, 2], ink }));
}

const PITCH = 4.5;
function city(w, h) {
  const [cols, rows] = w > h ? [7, 5] : [5, 7];
  const ink = [];
  for (let by = 0; by < rows; by++) {
    for (let bx = 0; bx < cols; bx++) {
      for (let i = 0; i < 9; i++) {
        // One block keeps an open row, which also brings the total to 312.
        if (bx === 2 && by === 2 && i > 2 && i < 6) continue;
        ink.push([bx * PITCH + (i % 3) + 0.5, by * PITCH + Math.floor(i / 3) + 0.5, 0.88]);
      }
    }
  }
  const street = (n) => n * PITCH - (PITCH - 3) / 2;
  const route = [[1, 1], [3, 1], [3, 3], [cols - 1, 3], [cols - 1, rows - 1], [2, rows - 1], [2, 2], [1, 2], [1, 1]].map((p) => p.map(street));
  const legs = route.slice(1).map((p, i) => Math.abs(p[0] - route[i][0]) + Math.abs(p[1] - route[i][1]));
  const length = legs.reduce((a, b) => a + b, 0);
  const red = (t) => {
    let d = (t * 7) % length;
    let i = 0;
    while (d > legs[i]) d -= legs[i++];
    const k = d / legs[i];
    return [0, 1].map((a) => route[i][a] + (route[i + 1][a] - route[i][a]) * k).concat(1.1);
  };
  return fit(w, h, cols * PITCH - 1.5, rows * PITCH - 1.5, () => ({ red, ink }));
}

const LANDINGS = [[3, 0], [11, 6], [15, 0], [21.5, 0], [25.5, 1], [27.5, 3], [29.5, 5], [31, 7]];
const HOP = 0.62;
function jump(w, h) {
  const top = 18; // the ground surface, counted down from the top
  const ink = [];
  const block = (x, up, cw, ch, s = 0.92) => {
    for (let r = 0; r < ch; r++) for (let c = 0; c < cw; c++) ink.push([x + c + 0.5, top - up - r - 0.5, s]);
  };
  block(0, -6, 16, 6); // ground, a gap, ground
  block(20, -6, 14, 6);
  block(9, 0, 4, 4); // pipe
  block(8, 4, 6, 2);
  for (let i = 0; i < 8; i++) block(25 + i, 0, 1, i + 1); // stairs
  block(17, 8, 6, 2, 0.7); // ledges
  block(0, 10, 4, 2, 0.7);
  block(32, 8, 1, 6, 0.5); // flag
  block(30, 11, 2, 3, 0.7);
  for (const [x, up] of [[6, 14], [19, 13]]) for (let r = 0; r < 3; r++) block(x + r, up + r, 8 - r * 2, 1, 0.4); // clouds
  const red = (t) => {
    const last = LANDINGS.length - 1;
    const step = (t / HOP) % (last * 2);
    const n = Math.floor(step);
    const [a, b] = n < last ? [n, n + 1] : [last * 2 - n, last * 2 - n - 1];
    const k = Math.min(1, (step - n) / 0.82); // the rest of each hop is spent standing
    const [[ax, ay], [bx, by]] = [LANDINGS[a], LANDINGS[b]];
    const up = ay + (by - ay) * k + 4 * k * (1 - k) * (2.4 + Math.abs(by - ay) / 2);
    return [ax + (bx - ax) * k, top - up - 0.75, 1.5];
  };
  return fit(w, h, 34, 24, () => ({ red, ink }));
}

// Everyone folds into the one red square.
function dot(w, h) {
  const red = [w / 2, h / 2, Math.min(w, h)];
  return { items: Array.from({ length: COUNT }, (_, i) => (i ? [w / 2, h / 2, 0] : red)), red: () => red };
}

export const forms = { crowd, gate, register, city, jump, dot };
export const MOVING = new Set(['gate', 'city', 'jump']);
