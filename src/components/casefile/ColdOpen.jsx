import { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { SECTION_LABEL, formatCount, formatDollars, parseTypoNumbers } from './shared.js';

// Scroll milestones (0..1 across the pinned section).
const GROW_START = 0.34;
const GROW_END = 0.6;
const SNAP = 0.84;

function valueAt(p, { big, small }) {
  if (p < GROW_START || p >= SNAP) return small;
  if (p >= GROW_END) return big;
  const t = (p - GROW_START) / (GROW_END - GROW_START);
  const eased = t * t * (3 - 2 * t);
  return small * (big / small) ** eased;
}

function countAt(p, counter) {
  if (p < GROW_START) return 0;
  if (p >= GROW_END) return counter.value;
  const t = (p - GROW_START) / (GROW_END - GROW_START);
  const eased = t * t * (3 - 2 * t);
  return counter.value * eased;
}

/**
 * The pitch's opening, as a pinned scene. For PokaYoke the counter
 * overshoots from the right amount to the credited one as the reader
 * scrolls, then snaps back. For Parwana a register counter counts up from
 * zero to its value by about 60% progress and then holds. Both numbers come
 * from the data file, never typed here.
 */
export default function ColdOpen({ lines, reduced, counter }) {
  const ref = useRef(null);
  const nums = parseTypoNumbers(lines);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });

  const amount = useTransform(scrollYProgress, (p) => {
    if (nums) return formatDollars(valueAt(p, nums));
    if (counter) return formatCount(countAt(p, counter));
    return '';
  });
  const label = useTransform(scrollYProgress, (p) => {
    if (nums) return p >= GROW_START && p < SNAP ? 'Was credited' : 'Should have been';
    if (counter) return counter.label;
    return '';
  });
  const shake = useTransform(scrollYProgress, [GROW_END - 0.02, GROW_END, GROW_END + 0.04], [0, -2.5, 0]);
  const o0 = useTransform(scrollYProgress, [0, 0.05, 0.3, 0.36], [1, 1, 1, 0.4]);
  const o1 = useTransform(scrollYProgress, [0.22, 0.32, 0.8, 0.86], [0.4, 1, 1, 0.4]);
  const o2 = useTransform(scrollYProgress, [0.78, 0.88], [0.4, 1]);
  const opacities = [o0, o1, o2];

  if (reduced) {
    return (
      <section ref={ref} aria-labelledby="case-cold-open" className="py-16">
        <p className={SECTION_LABEL}>Exhibit A</p>
        <h2 id="case-cold-open" className="mt-2 font-display text-xl uppercase sm:text-2xl">Cold open</h2>
        <ol className="mt-6 flex max-w-2xl flex-col gap-5">
          {lines.map((line) => (
            <li key={line} className="font-body text-lg leading-relaxed text-bone/90">{line}</li>
          ))}
        </ol>
        {nums ? (
          <p className="mt-8 font-display text-lg tabular-nums text-bone/80 sm:text-xl">
            {formatDollars(nums.small)} <span aria-hidden="true">→</span>
            <span className="sr-only"> became </span> {formatDollars(nums.big)}
          </p>
        ) : counter ? (
          <p className="mt-8 font-display text-lg tabular-nums text-bone/80 sm:text-xl">
            {counter.label}: {formatCount(counter.value)}
          </p>
        ) : null}
      </section>
    );
  }

  return (
    <section ref={ref} aria-labelledby="case-cold-open" className={`relative ${counter ? 'h-[240vh]' : 'h-[320vh]'}`}>
      <div className="sticky top-0 flex h-[100svh] flex-col justify-center gap-8 overflow-hidden py-16">
        <div>
          <p className={SECTION_LABEL}>Exhibit A · scroll slowly</p>
          <h2 id="case-cold-open" className="mt-2 font-display text-xl uppercase sm:text-2xl">Cold open</h2>
        </div>
        <ol className="flex max-w-2xl flex-col gap-4">
          {lines.map((line, i) => (
            <motion.li
              key={line}
              style={{ opacity: opacities[i] ?? 1 }}
              className={`font-body leading-relaxed text-bone ${i === 0 ? 'text-lg italic sm:text-xl' : 'text-base sm:text-lg'}`}
            >
              {line}
            </motion.li>
          ))}
        </ol>
        {(nums || counter) ? (
          <div aria-hidden="true" className="border-t border-bone/20 pt-5">
            <motion.p className="font-body text-[12px] font-bold uppercase tracking-[0.28em] text-bone/55">
              {label}
            </motion.p>
            <motion.p
              style={{ x: shake }}
              className="mt-2 whitespace-nowrap font-display text-[clamp(1.2rem,5.4vw,5rem)] leading-none tabular-nums text-paper"
            >
              {amount}
            </motion.p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
