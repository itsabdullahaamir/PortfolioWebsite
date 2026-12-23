// Checks the tiles between the plain site and the game: they fill the screen,
// none are down at the start, all are down at the end.
import assert from 'node:assert/strict';
import { tileGrid, tileOrder } from '../src/lib/worldTiles.js';

for (const [w, h] of [[360, 640], [1440, 900], [2560, 1440]]) {
  const grid = tileGrid(w, h);
  assert.ok(grid.cols * grid.size >= w && grid.rows * grid.size >= h, `${w}x${h} is not filled`);
  for (const [x, y] of [[w, 0], [w / 2, h / 2], [0, h]]) {
    const order = tileOrder(grid, x, y);
    assert.equal(order.length, grid.cols * grid.rows);
    const covered = (p) => order.filter((v) => v < p).length;
    assert.equal(covered(0), 0);
    assert.equal(covered(1), order.length);
    assert.ok(covered(0.3) > 0 && covered(0.3) < covered(0.7), 'the tiles do not spread');
  }
}
console.log('shift: ALL PASSED');
