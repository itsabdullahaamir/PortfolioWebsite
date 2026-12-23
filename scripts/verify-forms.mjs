// Checks the front page drawings: 313 finite squares each, all inside the box,
// and a CityMind square that never drives over a building.
import assert from 'node:assert/strict';
import { COUNT, forms } from '../src/components/portfolio/forms.js';

for (const [w, h] of [[640, 720], [340, 300], [375, 330]]) {
  for (const [name, form] of Object.entries(forms)) {
    const { items, red } = form(w, h);
    assert.equal(items.length, COUNT, `${name} has ${items.length} squares`);
    const inside = ([x, y, s]) => [x - s / 2, y - s / 2].every((v) => v >= -0.5) && x + s / 2 <= w + 0.5 && y + s / 2 <= h + 0.5;
    items.forEach((p, i) => assert.ok(p.every(Number.isFinite) && inside(p), `${name} ${w}x${h} square ${i}: ${p}`));
    for (let t = 0; t < 40; t += 0.05) {
      const p = red(t);
      assert.ok(inside(p), `${name} red leaves the box at ${t}`);
      if (name !== 'city') continue;
      for (const [x, y, s] of items.slice(1)) {
        const gap = (s + p[2]) / 2 - 0.01;
        assert.ok(Math.abs(x - p[0]) >= gap || Math.abs(y - p[1]) >= gap, `city red hits a block at ${t}`);
      }
    }
  }
}
console.log('forms: ALL PASSED');
