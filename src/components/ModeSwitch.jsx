import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useWorld } from '../lib/world.js';

const POINTER = ['#.......', '##......', '###.....', '####....', '#####...', '######..', '#######.', '####....', '#.##....', '...##...', '...##...'];

/**
 * The switch between the plain site and the game. It sits in the same corner on
 * both sides, above the tiles, so it is the one thing that holds still.
 */
export default function ModeSwitch() {
  const { pathname } = useLocation();
  const world = useWorld();
  const [atTop, setAtTop] = useState(true);

  useEffect(() => {
    const onScroll = () => setAtTop(window.scrollY < 120);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!['/', '/plain', '/game'].includes(pathname)) return null;
  const game = world === 'game';
  const side = (on) => `flex h-9 items-center gap-2 px-3.5 text-sm font-semibold transition-colors duration-200 ${
    on ? (game ? 'bg-bone text-ink' : 'bg-ink text-bone') : (game ? 'text-bone hover:bg-bone/20' : 'text-ink hover:bg-ink/10')
  }`;

  return (
    <div className={`${pathname === '/plain' ? 'absolute' : 'fixed'} right-4 top-4 z-[90] font-body sm:right-8 sm:top-6 print:hidden`}>
      <nav aria-label="Site version" className={`flex border-2 p-0.5 ${game ? 'border-bone bg-ink' : 'border-ink bg-bone'}`}>
        <Link to="/" aria-current={game ? undefined : 'true'} className={side(!game)}>Plain</Link>
        <Link to="/game" aria-current={game ? 'true' : undefined} className={side(game)}>
          Fun <span aria-hidden="true" className="h-2.5 w-2.5 bg-signal" />
        </Link>
      </nav>
      {pathname === '/' ? (
        <div aria-hidden="true" className={`pointer-events-none mt-2 flex items-start justify-end gap-2 pr-3 transition-opacity duration-200 ${atTop ? 'opacity-100' : 'opacity-0'}`}>
          <span className="pt-2.5 text-sm font-semibold text-ink">Make it fun</span>
          <svg viewBox="0 0 8 11" className="fun-pointer h-[33px] w-6" shapeRendering="crispEdges" fill="var(--ink)">
            {POINTER.flatMap((row, y) => [...row].map((c, x) => (c === '#' ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" /> : null)))}
          </svg>
        </div>
      ) : null}
    </div>
  );
}
