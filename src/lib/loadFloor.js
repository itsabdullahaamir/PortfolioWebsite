/**
 * The /floor chunk plus every image and font its first frame needs, so the
 * room never appears half drawn. MainMenu calls it early to warm the cache;
 * App.jsx uses it as the lazy() loader. Repeat calls reuse the same work.
 */
export const loadFloor = () =>
  Promise.all([import('../screens/Floor.jsx'), import('../game/scenes/overworld.js')]).then(
    async ([screen, scene]) => {
      await scene.preloadFloor();
      return screen;
    },
  );
