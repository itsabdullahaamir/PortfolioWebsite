/** Square tiles that cover a w x h screen, a few pixels over at the far edges. */
export function tileGrid(w, h) {
  const size = Math.max(28, Math.ceil(w / 24));
  return { size, cols: Math.ceil(w / size), rows: Math.ceil(h / size) };
}

/**
 * When each tile flips, from 0 up to but never reaching 1, spreading out from
 * (x, y). The jitter is what makes the edge look like pixels and not a circle.
 */
export function tileOrder({ size, cols, rows }, x, y) {
  const order = new Float32Array(cols * rows);
  let max = 0;
  for (let i = 0; i < order.length; i++) {
    const n = Math.sin(i * 78.233 + 3.1) * 43758.5453;
    const far = Math.hypot(((i % cols) + 0.5) * size - x, (Math.floor(i / cols) + 0.5) * size - y);
    order[i] = far + (n - Math.floor(n)) * size * 5;
    max = Math.max(max, order[i]);
  }
  return order.map((v) => (v / max) * 0.999);
}
