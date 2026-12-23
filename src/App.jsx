import { lazy, Suspense, useLayoutEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, useLocation, useOutlet } from 'react-router-dom';
import { AnimatePresence, useReducedMotion } from 'framer-motion';
import { ProgressProvider } from './context/ProgressContext.jsx';
import { SettingsProvider, useSettings } from './context/SettingsContext.jsx';
import { MusicProvider } from './context/MusicContext.jsx';
import { ToastProvider } from './components/ToastProvider.jsx';
import AmbientLayer from './components/AmbientLayer.jsx';
import BackgroundMusic from './components/BackgroundMusic.jsx';
import EscapeBack from './components/EscapeBack.jsx';
import SettingsOverlay from './components/SettingsOverlay.jsx';
import PageTransition, { noteRouteChange } from './components/PageTransition.jsx';
import WorldShift from './components/WorldShift.jsx';
import ModeSwitch from './components/ModeSwitch.jsx';
import Portfolio from './screens/Portfolio.jsx';
import PlainResume from './screens/PlainResume.jsx';
import DesignGallery from './screens/DesignGallery.jsx';
import { loadFloor } from './lib/loadFloor.js';
import { worldOf } from './lib/world.js';
// The game is split out of the main bundle: a visitor who only reads the
// plain site never downloads it.
const loadTitle = () => import('./screens/TitleScreen.jsx');
const TitleScreen = lazy(loadTitle);
const ChapterSelect = lazy(() => import('./screens/ChapterSelect.jsx'));
const EpisodeView = lazy(() => import('./screens/EpisodeView.jsx'));
const Floor = lazy(loadFloor);
const Play = lazy(() => import('./screens/Play.jsx'));
const CaseFile = lazy(() => import('./screens/CaseFileStory.jsx'));
const gameFallback = (
  <main className="game-surface flex min-h-screen items-center justify-center bg-ink">
    <p role="status" className="animate-pulse font-display text-base uppercase tracking-[0.2em] text-bone/70">
      Loading
    </p>
  </main>
);

let portfolioScroll = 0;
const keepPortfolioScroll = (y) => { portfolioScroll = y; };

/**
 * Route-change transition. `TitleScreen`/`ChapterSelect`/`EpisodeView`/
 * `PlainResume` are nested under one layout `<Route element={<AnimatedOutlet />}>`
 * rather than each getting an `element` directly on the top-level
 * `<Routes>`, specifically so this can use `useOutlet()` instead of the
 * `<Routes location={location} key={location.pathname}>` trick most
 * framer-motion/react-router writeups suggest. That trick was tried
 * first and, in manual testing, never actually mounted the new matched
 * screen after a navigation — `useOutlet()` (giving `PageTransition.jsx`
 * itself the `location.pathname` key, rather than `Routes`) is the
 * documented fallback for exactly this kind of failure and is what's
 * used here.
 *
 * `noteRouteChange()` is called during render, deliberately: the
 * transition is now a directional camera dolly (in when going deeper,
 * out when coming back to the menu — see `PageTransition.jsx`), and both
 * the outgoing screen and the incoming one have to agree on which way
 * the camera is moving. The outgoing one is an element `AnimatePresence`
 * is holding onto, so its props are frozen at the previous navigation's
 * values and can't carry the answer; a module-level value set here,
 * before either child renders, can. It's idempotent per pathname, so
 * StrictMode's double render is harmless.
 *
 * The scroll reset is standard SPA behaviour the app didn't have —
 * React Router does not reset scroll on navigation, so arriving at a
 * screen part-way down the previous one's scroll position was already
 * possible. It matters more now because the transition wrapper is
 * viewport-fixed while animating: without this, a long page would snap
 * from its top (where the animation framed it) to a stale scroll offset
 * the instant it settled. `PageTransition.jsx` freezes the OUTGOING
 * screen's own scroll position so this reset doesn't yank it mid-fade.
 */
function AnimatedOutlet() {
  const { pathname } = useLocation();
  const element = useOutlet();
  const { motion: motionEnabled } = useSettings();
  const instant = useReducedMotion() || !motionEnabled;
  const world = worldOf(pathname);
  const [shown, setShown] = useState({ pathname, element, world });

  // Going between the plain site and the game keeps the old screen up until
  // WorldShift has hidden it. Every other move shows the new screen at once.
  const crossing = shown.world !== world && !instant;
  const show = () => {
    if (shown.pathname === '/') keepPortfolioScroll(world === 'plain' ? window.scrollY : 0);
    setShown({ pathname, element, world });
  };
  if (!crossing && shown.pathname !== pathname) show();
  const screen = crossing ? shown : { pathname, element, world };

  noteRouteChange(screen.pathname);

  // Coming back from a case study returns to the same place on the front page.
  useLayoutEffect(() => {
    window.scrollTo(0, screen.pathname === '/' ? portfolioScroll : 0);
  }, [screen.pathname]);

  return (
    <>
      {screen.world === 'plain' ? (
        <div key={screen.pathname} className="page-in">{screen.element}</div>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <PageTransition key={screen.pathname}>{screen.element}</PageTransition>
        </AnimatePresence>
      )}
      <WorldShift crossing={crossing} world={world} ready={crossing && world === 'game' ? loadTitle().catch(() => {}) : null} onCovered={show} />
    </>
  );
}

/**
 * Router root. `/` is the plain portfolio, `/game` the title screen.
 * Provider nesting: ProgressProvider -> SettingsProvider -> ToastProvider,
 * wrapping the routed screens. No resume copy lives here — every screen
 * below reads from src/data/episodes.js.
 *
 * `AmbientLayer` is mounted once here, inside SettingsProvider, so it can
 * read useSettings().motion — it renders the mechanic-5 film grain
 * overlay and syncs the `motion-off` class onto <html> (see its own
 * doc comment for why). It renders nothing itself besides that overlay.
 *
 * `BackgroundMusic` (the site-wide "radio" plus top-right Settings gear
 * button in one fixed flex row) is likewise mounted once here rather than
 * by `MainMenu.jsx` — mounting it here means playback survives every route
 * change and the gear button appears on every route, even before music
 * starts. It gates playback on `useSettings().music` and `MusicProvider`'s
 * `started` flag, which `TitleScreen.jsx` flips true the moment its beat
 * sequence reaches MENU — so music still never starts during beats 0-2,
 * only once the menu itself is showing.
 *
 * `SettingsOverlay` is mounted once here BEFORE `<Routes>` so its
 * capture-phase `Escape` listener registers ahead of any route-level
 * capture listener (such as `/play/:id`'s journal dialog). When open it
 * closes itself and stops propagation; when closed it is a no-op so route
 * dialogs and `EscapeBack` keep their normal ownership.
 *
 * The four screens are nested under a layout route (`<AnimatedOutlet />`)
 * rather than each having its own top-level `element` — see that
 * component's doc comment for why (route-transition motion, added on
 * direct user request for a "parallax effect" between menus).
 */
export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <ProgressProvider>
        <SettingsProvider>
          <MusicProvider>
            <ToastProvider>
              <AmbientLayer />
              <BackgroundMusic />
              <EscapeBack />
              <SettingsOverlay />
              <ModeSwitch />
              <Routes>
                <Route element={<AnimatedOutlet />}>
                  <Route path="/" element={<Portfolio />} />
                  <Route path="/game" element={<Suspense fallback={gameFallback}><TitleScreen /></Suspense>} />
                  <Route path="/chapters" element={<Suspense fallback={gameFallback}><ChapterSelect /></Suspense>} />
                  <Route path="/chapters/:id" element={<Suspense fallback={gameFallback}><EpisodeView /></Suspense>} />
                  <Route path="/plain" element={<PlainResume />} />
                  {/* The graphic-design surface. Not in spec section 7's
                      route list; added on direct user request for a link
                      that can be sent as proof of the TEDx role. Ungated
                      and one level deep, exactly like /plain, so it sits
                      beside the reading surfaces rather than inside the
                      game. See screens/DesignGallery.jsx. */}
                  <Route path="/design" element={<DesignGallery />} />
                  {/* The game surface. /floor is the walkable overworld
                      behind NEW GAME; /play/:id is one room on it. Both
                      sit inside the same AnimatedOutlet layout as every
                      other screen so the camera dolly, the scroll reset
                      and ESC all treat them like anywhere else. */}
                  <Route path="/floor" element={<Suspense fallback={gameFallback}><Floor /></Suspense>} />
                  <Route path="/play/:id" element={<Suspense fallback={gameFallback}><Play /></Suspense>} />
                  <Route path="/case/:id" element={<Suspense fallback={gameFallback}><CaseFile /></Suspense>} />
                </Route>
              </Routes>
            </ToastProvider>
          </MusicProvider>
        </SettingsProvider>
      </ProgressProvider>
    </BrowserRouter>
  );
}
