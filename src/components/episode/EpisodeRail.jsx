import { useEffect, useRef, useState } from 'react';
import { Hero } from './exhibits.jsx';

/** He walks down the side of the page as you scroll. Each stop is a link. */
export default function EpisodeRail({ panels, reducedMotion }) {
  const [at, setAt] = useState(0);
  const [row, setRow] = useState(0);
  const [walking, setWalking] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    let timer;
    const update = () => {
      const y = window.scrollY;
      const room = document.documentElement.scrollHeight - window.innerHeight;
      setAt(room > 0 ? y / room : 0);
      if (y !== lastY.current) setRow(y > lastY.current ? 0 : 1);
      lastY.current = y;
      setWalking(true);
      clearTimeout(timer);
      timer = setTimeout(() => setWalking(false), 140);
    };
    window.addEventListener('scroll', update, { passive: true });
    return () => {
      window.removeEventListener('scroll', update);
      clearTimeout(timer);
    };
  }, []);

  // Pinned scenes report where they are stuck, so measure from the stack instead.
  const go = (index) => {
    const stack = document.querySelector('.ep-stack');
    let top = stack.getBoundingClientRect().top + window.scrollY;
    for (let i = 0; i < index; i += 1) top += stack.children[i].offsetHeight;
    window.scrollTo({ top, behavior: reducedMotion ? 'auto' : 'smooth' });
  };

  return (
    <nav aria-label="Scenes" className="fixed right-6 top-1/2 z-20 hidden h-[52vh] -translate-y-1/2 lg:block">
      <span aria-hidden="true" className="absolute inset-y-0 right-[15px] border-r-4 border-dotted border-bone/50" />
      <ol className="flex h-full flex-col items-end justify-between">
        {panels.map((panel, index) => (
          <li key={panel.header}>
            <button type="button" onClick={() => go(index)} aria-label={panel.header} className="group relative flex h-8 w-8 items-center justify-center">
              <span className="block h-3 w-3 border-2 border-ink bg-bone transition-transform group-hover:scale-150" />
              <span aria-hidden="true" className="absolute right-full mr-2 hidden whitespace-nowrap bg-ink px-2 py-1 font-body text-xs font-bold text-bone group-hover:block group-focus-visible:block">
                {panel.header}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <span className="pointer-events-none absolute right-0 -translate-y-1/2" style={{ top: `${at * 100}%` }}>
        <Hero row={row} size={32} walking={walking && !reducedMotion} />
      </span>
    </nav>
  );
}
