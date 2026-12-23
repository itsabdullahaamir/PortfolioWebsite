import { useEffect, useRef } from 'react';

/** Episode header: the pixel room behind this episode's door, title along the bottom. */
export default function EpisodeMasthead({ episode, span, viewed, reducedMotion, nav, children }) {
  const imageRef = useRef(null);

  useEffect(() => {
    if (reducedMotion) return undefined;
    const drift = (event) => {
      const x = (0.5 - event.clientX / window.innerWidth) * 24;
      if (imageRef.current) imageRef.current.style.transform = `scale(1.05) translateX(${x}px)`;
    };
    window.addEventListener('pointermove', drift);
    return () => window.removeEventListener('pointermove', drift);
  }, [reducedMotion]);

  const meta = [
    `${episode.panels.length} ${episode.panels.length === 1 ? 'panel' : 'panels'}`,
    span,
    viewed && 'Viewed',
  ].filter(Boolean);

  return (
    <header className="relative overflow-hidden bg-ink">
      <div className="absolute inset-x-0 top-0 h-[46vh] overflow-hidden">
        <img
          ref={imageRef}
          src={`${import.meta.env.BASE_URL}rooms/${episode.id}.webp`}
          alt=""
          aria-hidden="true"
          className="h-full w-full object-cover object-[50%_45%] transition-transform duration-300 ease-out"
          style={{ imageRendering: 'pixelated', transform: 'scale(1.05)' }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            backgroundImage:
              'linear-gradient(to top, var(--ink) 0%, transparent 30%), linear-gradient(to bottom, color-mix(in oklab, var(--ink) 80%, transparent) 0%, transparent 30%)',
          }}
        />
      </div>
      <div className="relative mx-auto h-[45vh] w-full max-w-3xl px-6">{nav}</div>
      <div className="relative mx-auto w-full max-w-3xl px-6 pb-10">
        <p className="font-body text-xs uppercase tracking-[0.28em] text-bone/70">
          Episode {episode.number}
        </p>
        {/* Signal use 1 of 2. */}
        <h1 className="mt-2 font-display text-xl uppercase leading-[1.05] text-signal sm:text-2xl">
          {episode.title}
        </h1>
        {episode.coldOpen ? (
          <p className="mt-4 max-w-2xl font-body text-base leading-relaxed text-bone sm:text-lg">
            {episode.coldOpen}
          </p>
        ) : null}
        <p className="mt-2 max-w-2xl font-body text-sm leading-relaxed text-bone/75">
          {episode.subtitle}
        </p>
        <p className="mt-4 font-body text-xs uppercase tracking-[0.18em] text-bone/60">
          {meta.join(' · ')}
        </p>
        {children}
      </div>
    </header>
  );
}
