import { useRef } from 'react';
import { motion, useInView, useScroll, useTransform } from 'framer-motion';
import Exhibit from './exhibits.jsx';

/**
 * One fact, full screen: the words on one side, something to touch on the
 * other. Words always come first in the DOM and never wait on the exhibit.
 */
export default function EpisodeScene({ panel, index, total, reducedMotion }) {
  const ref = useRef(null);
  const seen = useInView(ref, { once: true, amount: 0.3 });
  const { scrollYProgress } = useScroll();
  const drift = useTransform(scrollYProgress, [index / (total + 2), (index + 2) / (total + 2)], ['12%', '-38%']);
  const enter = (from) => ({
    initial: false,
    animate: reducedMotion || seen ? { x: 0, opacity: 1 } : { x: from, opacity: 0 },
    transition: { duration: reducedMotion ? 0 : 0.55, ease: [0.2, 0.8, 0.2, 1] },
  });

  return (
    <section ref={ref} id={`panel-${index}`} aria-labelledby={`panel-${index}-title`} className="ep-scene">
      <div aria-hidden="true" className="ep-edge" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden">
        <div className="ep-surface" />
        <motion.p className="ep-ghost font-display uppercase" style={reducedMotion ? undefined : { x: drift }}>
          {panel.header}
        </motion.p>
      </div>
      <div className="mx-auto grid w-full max-w-6xl items-center gap-8 overflow-x-clip px-6 py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-14 lg:pr-20">
        <motion.div {...enter(-60)}>
          <p className="font-body text-sm font-bold" style={{ color: 'var(--ep-accent)' }}>{panel.timestamp}</p>
          <h2 id={`panel-${index}-title`} className="mt-2 font-display text-xl uppercase leading-[1.02] sm:text-2xl">
            {panel.header}
          </h2>
          <p className="mt-5 max-w-[34rem] font-body text-base leading-relaxed">{panel.body}</p>
          <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-1">
            {panel.tags.map((tag) => <li key={tag} className="font-body text-sm font-semibold opacity-75">{tag}</li>)}
          </ul>
          {panel.link ? (
            <a href={panel.link} target="_blank" rel="noreferrer" className="mt-5 inline-block font-body text-sm font-bold underline decoration-2 underline-offset-4" style={{ color: 'var(--ep-accent)' }}>
              See the code <span aria-hidden="true">↗</span>
            </a>
          ) : null}
        </motion.div>
        {panel.exhibit ? (
          <motion.div {...enter(60)}>
            <p className="mb-3 font-body text-sm font-bold">{panel.exhibit.prompt}</p>
            <div className="ep-frame h-[400px] overflow-hidden p-4 sm:p-6 lg:h-[min(56vh,500px)]">
              <Exhibit data={panel.exhibit} reducedMotion={reducedMotion} />
            </div>
          </motion.div>
        ) : null}
      </div>
    </section>
  );
}
