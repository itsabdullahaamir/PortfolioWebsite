/**
 * Pixel sprites for the game surface (20 Dec, after the user rejected the
 * code-drawn "SVG feel"). All sheets are Kenney packs, CC0 / public domain,
 * served from public/sprites/kenney/ (see public/CLAUDE.md for sources).
 *
 * A frame is [sheet, col, row, wTiles = 1, hTiles = 1]. Scenes never use raw
 * coordinates; they name a frame from FRAMES so a sprite can be re-picked
 * here without touching a scene. Pixel art is drawn with smoothing off.
 *
 * Loading is async; `drawSprite` simply skips a frame whose sheet has not
 * arrived yet (first frame or two), and the verifier's stub ctx never has
 * images, so scenes must not depend on a sprite having drawn.
 */

const BASE = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';

// step = tile size + spacing in the source sheet.
export const SHEETS = {
  dungeon: { src: 'sprites/kenney/dungeon.png', tile: 16, step: 16 }, // Tiny Dungeon, packed
  indoor: { src: 'sprites/kenney/indoor.png', tile: 16, step: 17 }, // Roguelike Indoor, 1px margin
  town: { src: 'sprites/kenney/town.png', tile: 16, step: 16 }, // Tiny Town, packed
  hero: { src: 'sprites/player.png', tile: 16, step: 16 }, // the owner: rows down, up, left, right; 3 walk frames
  onebit: { src: 'sprites/kenney/onebit.png', tile: 16, step: 16 }, // 1-Bit Pack, colored, packed
};

export const FRAMES = {
  // Floor and walls (Tiny Dungeon)
  floorSand: ['dungeon', 0, 4],
  floorSand2: ['dungeon', 1, 4],
  floorPlank: ['dungeon', 0, 3],
  wallStone: ['dungeon', 4, 2],
  wallStone2: ['dungeon', 9, 4],
  doorShut: ['dungeon', 9, 3],
  doorDouble: ['dungeon', 10, 3, 2, 1],
  doorOpen: ['dungeon', 9, 1],
  // People (Tiny Dungeon). Front-facing only; flip horizontally for left.
  player: ['hero', 0, 0],
  teacher: ['dungeon', 0, 7],
  student1: ['dungeon', 2, 7],
  student2: ['dungeon', 4, 7],
  student3: ['dungeon', 3, 8],
  student4: ['dungeon', 4, 8],
  student5: ['dungeon', 2, 8],
  student6: ['dungeon', 3, 9],
  student7: ['dungeon', 4, 9],
  // Furniture (Roguelike Indoor)
  tableWide: ['indoor', 0, 0, 2, 1],
  tableRound: ['indoor', 3, 0, 2, 1],
  chair: ['indoor', 1, 2],
  chairSide: ['indoor', 2, 2],
  deskDrawers: ['indoor', 4, 5],
  plant: ['indoor', 16, 0],
  plant2: ['indoor', 17, 0],
  candle: ['indoor', 19, 3],
  candelabra: ['indoor', 19, 0],
  pinboard: ['indoor', 20, 12, 2, 1],
  frameSmall: ['indoor', 19, 12],
  cabinet: ['indoor', 14, 14],
  cabinetTall: ['indoor', 14, 15],
  ladder: ['indoor', 21, 9, 1, 3],
  piano: ['indoor', 23, 8, 2, 1],
  rugRed: ['indoor', 16, 8, 3, 2],
  rugGreen: ['indoor', 16, 10, 3, 2],
  counter: ['indoor', 0, 13, 2, 1],
  bookshelf: ['indoor', 12, 13, 2, 2],
  mirror: ['indoor', 22, 14, 1, 2],
};

const cache = {};
const loading = {};

export function loadSheets() {
  if (typeof Image === 'undefined') return Promise.resolve(cache);
  return Promise.all(
    Object.entries(SHEETS).map(
      ([name, s]) => {
        if (cache[name]) return Promise.resolve(cache[name]);
        if (loading[name]) return loading[name];
        loading[name] = new Promise((resolve) => {
          const img = new Image();
          img.onload = () => {
            cache[name] = img;
            delete loading[name];
            resolve(img);
          };
          img.onerror = () => {
            delete loading[name];
            resolve(null);
          };
          img.src = BASE + s.src;
        });
        return loading[name];
      }
    ),
  ).then(() => cache);
}

/** Draw a named frame with its top-left at (x, y), `scale` virtual px per sprite px. */
export function drawSprite(g, name, x, y, scale = 3, flip = false) {
  return drawFrame(g, FRAMES[name], x, y, scale, flip);
}

/** Same, for a raw [sheet, col, row, w, h] tuple a scene defines locally. */
export function drawFrame(g, f, x, y, scale = 3, flip = false) {
  if (!f || !g.drawImage) return false;
  const [sheet, col, row, wt = 1, ht = 1] = f;
  const img = cache[sheet];
  if (!img) return false;
  const s = SHEETS[sheet];

  const prev = g.imageSmoothingEnabled;
  g.imageSmoothingEnabled = false;

  for (let j = 0; j < ht; j++) {
    for (let i = 0; i < wt; i++) {
      const srcX = (col + i) * s.step;
      const srcY = (row + j) * s.step;
      const drawI = flip ? (wt - 1 - i) : i;
      const destX = x + drawI * s.tile * scale;
      const destY = y + j * s.tile * scale;
      
      g.drawImage(img, srcX, srcY, s.tile, s.tile, destX, destY, s.tile * scale, s.tile * scale);
    }
  }
  g.imageSmoothingEnabled = prev;
  return true;
}

/** Size in virtual px of a named frame at `scale`. */
export function spriteSize(name, scale = 3) {
  const [sheet, , , wt = 1, ht = 1] = Array.isArray(name) ? name : FRAMES[name];
  const s = SHEETS[sheet];
  return { w: wt * s.tile * scale, h: ht * s.tile * scale };
}
