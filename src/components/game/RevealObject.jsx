import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { buildClipPath, getMaterialMeta } from './material.js';

/**
 * Physical reveal card that drops into the upper-middle of the canvas
 * whenever a beat is unlocked, holds ~1.8s so the player can read it,
 * then flies (scale down + translate) into the Journal button.
 *
 * Under reduced motion, the card simply appears for 1.8s and disappears
 * while updating the counter — no drop or flight animation.
 *
 * Queuing is owned by Play.jsx, which passes one active `item` at a time.
 */

const HOLD_MS = 1800;
const FLY_MS = 420;

export default function RevealObject({
  item,
  material,
  journalButtonRef,
  reducedMotion,
  onArrive,
  onDone,
}) {
  const mat = getMaterialMeta(material);
  const cardRef = useRef(null);
  const arrivedRef = useRef(false);
  const [stage, setStage] = useState('hold'); // 'hold' | 'fly'
  const [flight, setFlight] = useState({ x: 0, y: 0 });

  const tilt = useMemo(() => {
    if (reducedMotion) return 0;
    return item.id % 2 === 0 ? -1.4 : 1.3;
  }, [item.id, reducedMotion]);

  const clipPath = useMemo(() => buildClipPath(item.id * 17 + 3, 2, 5), [item.id]);

  useEffect(() => {
    arrivedRef.current = false;

    let flyTimer = null;

    const holdTimer = setTimeout(() => {
      if (reducedMotion) {
        if (!arrivedRef.current) {
          arrivedRef.current = true;
          onArrive(item);
        }
        onDone(item.id);
        return;
      }

      const cardEl = cardRef.current;
      const targetEl = journalButtonRef?.current;
      if (cardEl && targetEl) {
        const cardRect = cardEl.getBoundingClientRect();
        const targetRect = targetEl.getBoundingClientRect();
        setFlight({
          x: targetRect.left + targetRect.width / 2 - (cardRect.left + cardRect.width / 2),
          y: targetRect.top + targetRect.height / 2 - (cardRect.top + cardRect.height / 2),
        });
      }
      setStage('fly');

      flyTimer = setTimeout(() => {
        if (!arrivedRef.current) {
          arrivedRef.current = true;
          onArrive(item);
        }
        onDone(item.id);
      }, FLY_MS);
    }, HOLD_MS);

    return () => {
      clearTimeout(holdTimer);
      clearTimeout(flyTimer);
    };
  }, [item, journalButtonRef, onArrive, onDone, reducedMotion]);

  const animateProps = reducedMotion
    ? { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 }
    : stage === 'fly'
      ? { opacity: 0.12, x: flight.x, y: flight.y, scale: 0.14, rotate: tilt + 10 }
      : { opacity: 1, x: 0, y: 0, scale: 1, rotate: tilt };

  const transitionProps = reducedMotion
    ? { duration: 0 }
    : stage === 'fly'
      ? { duration: FLY_MS / 1000, ease: [0.4, 0, 0.2, 1] }
      : { duration: 0.26, ease: 'easeOut' };

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[9.5rem] z-20 flex justify-center px-5 sm:top-[18%]">
      <motion.div
        ref={cardRef}
        initial={reducedMotion ? false : { opacity: 0, y: -28, scale: 0.94, rotate: tilt }}
        animate={animateProps}
        transition={transitionProps}
        className="relative w-full max-w-sm"
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 translate-x-[5px] translate-y-[5px] ${mat.shadowBg}`}
          style={{ clipPath }}
        />
        <div
          className={`relative border-[3px] px-4 py-3 sm:px-5 sm:py-3.5 ${mat.className} ${mat.border}`}
          style={{ clipPath }}
        >
          <p className={`font-body text-[11px] font-bold uppercase tracking-[0.16em] ${mat.subtleText}`}>
            {item.beat.label}
          </p>
          <p className="mt-1 font-body text-sm font-medium leading-snug">{item.beat.text}</p>
        </div>
      </motion.div>
    </div>
  );
}
