import { useLocation } from 'react-router-dom';

// The site has two halves: the plain portfolio and the game. Case files and the
// design gallery belong to both, so they stay in whichever half led there.
const PLAIN = /^\/(plain\/?)?$/;
const GAME = /^\/(game|floor|play|chapters)(\/|$)/;

let last = 'plain';

/** Safe to call during render: the same path always gives the same answer. */
export function worldOf(pathname) {
  if (PLAIN.test(pathname)) last = 'plain';
  else if (GAME.test(pathname)) last = 'game';
  return last;
}

export const homeOf = (world) => (world === 'game' ? '/game' : '/');

export const useWorld = () => worldOf(useLocation().pathname);
