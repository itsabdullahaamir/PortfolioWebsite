import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

/** "What do you do next?" at the end of an episode. The timer bar is scenery: nothing happens when it runs out. */
export default function EpisodeChoice({ options, reducedMotion }) {
  const navigate = useNavigate();
  const containerRef = useRef(null);
  const [onScreen, setOnScreen] = useState(false);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        setOnScreen(entry.isIntersecting);
        if (entry.isIntersecting) setSeen(true);
      },
      { threshold: 0.4 },
    );
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!onScreen) return undefined;
    const handleKeyDown = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target.closest?.('input, textarea, [role="dialog"]')) return;
      const option = options[Number(event.key) - 1];
      if (option) navigate(option.to);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onScreen, options, navigate]);

  return (
    <section ref={containerRef} aria-labelledby="episode-choice" className="border-2 border-ink bg-ink p-5 sm:p-7">
      <h2 id="episode-choice" className="font-display text-lg uppercase text-bone">
        What do you do next?
      </h2>
      {reducedMotion ? null : (
        <div
          aria-hidden="true"
          className="mt-4 h-1 origin-center bg-bone/70 transition-transform duration-[12000ms] ease-linear"
          style={{ transform: seen ? 'scaleX(0)' : 'scaleX(1)' }}
        />
      )}
      <ol className="mt-5 grid gap-3 sm:grid-cols-2">
        {options.map((option, index) => (
          <li key={option.to}>
            <Link
              to={option.to}
              className="group flex h-full min-h-[64px] items-center gap-4 border-2 border-bone/40 p-4 text-bone transition-colors duration-150 hover:border-bone hover:bg-bone hover:text-ink focus-visible:border-bone focus-visible:bg-bone focus-visible:text-ink"
            >
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center border border-current font-display text-sm"
              >
                {index + 1}
              </span>
              <span className="min-w-0">
                <span className="block font-display text-base uppercase leading-tight">{option.label}</span>
                <span className="mt-1 block font-body text-sm opacity-75">{option.hint}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
