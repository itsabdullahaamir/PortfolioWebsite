/**
 * Headless test for the shared game-feel toolkit (shake, hitstop, particles).
 *
 * Imports createFeel directly from src/game/engine.js with no DOM stubs,
 * verifying that the engine stays importable in Node as well as obeying
 * all feel and reduced-motion invariants.
 *
 * Run with: npm run verify:feel
 */
import assert from 'node:assert/strict';
import { createFeel } from '../src/game/engine.js';

const STEP = 1 / 60;

// Deterministic PRNG helper for assertions that must not flake.
function seeded(seed = 12345) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

console.log('=== game feel verification ===\n');

// 1. Shake: nonzero within ±strength after one step, exactly {0,0} after 0.25s.
{
  const feel = createFeel({ reducedMotion: false, random: seeded(7) });
  feel.shake(5, 200);
  feel.step(STEP);
  const off = feel.offset();
  assert.ok(off.x !== 0 || off.y !== 0, 'offset() should be nonzero during active shake');
  assert.ok(Math.abs(off.x) <= 5 && Math.abs(off.y) <= 5, `offset() out of bounds: ${JSON.stringify(off)}`);

  let elapsed = STEP;
  while (elapsed < 0.25) {
    feel.step(STEP);
    elapsed += STEP;
  }
  assert.deepEqual(feel.offset(), { x: 0, y: 0 }, 'offset() should return exactly {0,0} after shake expires');
  console.log('  PASS  shake decays to {0,0} within 0.25s');
}

// 2. Overlapping shakes keep max strength and later end time.
{
  const feel = createFeel({ reducedMotion: false, random: () => 1 });
  feel.shake(2, 300);
  feel.shake(6, 120);
  feel.step(STEP);
  const early = feel.offset();
  assert.ok(early.x > 2 && early.x <= 6, `expected max strength 6 to dominate, got ${early.x}`);
  for (let i = 0; i < 12; i += 1) feel.step(STEP); // ~0.22s total: past 120ms, before 300ms
  const late = feel.offset();
  assert.ok(late.x > 0, `expected shake to stay alive until 300ms, got ${late.x}`);
  console.log('  PASS  overlapping shakes keep max strength and later end time');
}

// 3. Hitstop: 100ms freezes first 6 steps at 1/60s, false by step 7.
{
  const feel = createFeel({ reducedMotion: false, random: seeded(11) });
  feel.hitstop(100);
  const results = [];
  for (let i = 0; i < 7; i += 1) results.push(feel.step(STEP));
  assert.deepEqual(
    results,
    [true, true, true, true, true, true, false],
    `expected 6 frozen steps then false, got ${JSON.stringify(results)}`,
  );
  console.log('  PASS  hitstop(100) freezes 6 steps and resumes on step 7');
}

// 4. Particles: spawn 20, move after a step, all gone after life + 0.1s.
{
  const feel = createFeel({ reducedMotion: false, random: seeded(19) });
  const life = 0.6;
  feel.burst({ x: 100, y: 100, count: 20, life });
  assert.equal(feel.particles.length, 20, 'expected 20 particles');
  const before = feel.particles.map((p) => ({ x: p.x, y: p.y }));
  feel.step(STEP);
  const movedCount = feel.particles.filter((p, i) => p.x !== before[i].x || p.y !== before[i].y).length;
  assert.equal(movedCount, 20, 'all particles should move after one step');

  let elapsed = STEP;
  while (elapsed < life + 0.1) {
    feel.step(STEP);
    elapsed += STEP;
  }
  assert.equal(feel.particles.length, 0, `expected 0 live particles after life + 0.1s, got ${feel.particles.length}`);
  console.log('  PASS  burst particles spawn, move, and expire cleanly');
}

// 5. Particle cap: requesting 400 leaves at most 300 live.
{
  const feel = createFeel({ reducedMotion: false, random: seeded(23) });
  feel.burst({ x: 200, y: 200, count: 400 });
  assert.ok(feel.particles.length <= 300, `expected <= 300 live particles, got ${feel.particles.length}`);
  assert.equal(feel.particles.length, 300, 'expected cap to hold exactly 300 live particles');
  console.log('  PASS  particle pool caps at 300 live particles');
}

// 6. Reduced motion: shake & burst are no-ops, offset is {0,0}, hitstop still freezes.
{
  const feel = createFeel({ reducedMotion: true, random: () => 1 });
  feel.shake(8, 300);
  feel.burst({ x: 100, y: 100, count: 25 });
  feel.hitstop(50);
  assert.equal(feel.particles.length, 0, 'burst must be a no-op under reducedMotion');
  assert.deepEqual(feel.offset(), { x: 0, y: 0 }, 'offset must be {0,0} under reducedMotion');
  assert.equal(feel.step(STEP), true, 'hitstop must still freeze under reducedMotion');
  assert.deepEqual(feel.offset(), { x: 0, y: 0 }, 'offset must stay {0,0} after stepping under reducedMotion');
  console.log('  PASS  reducedMotion suppresses shake/burst while preserving hitstop');
}

console.log('\nALL PASSED');
