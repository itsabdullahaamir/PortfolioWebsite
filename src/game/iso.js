const BASE = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
const ROOT = `${BASE}sprites/kenney/iso/`;

let atlas = null;
let loading = null;
const tintedFrames = new Map();

function parseAtlas(xml, prefix) {
  const parsed = new DOMParser().parseFromString(xml, 'application/xml');
  if (parsed.querySelector('parsererror')) throw new Error(`Invalid ${prefix} atlas XML`);
  const frames = new Map();
  for (const node of parsed.querySelectorAll('SubTexture')) {
    frames.set(node.getAttribute('name'), {
      x: Number(node.getAttribute('x')),
      y: Number(node.getAttribute('y')),
      w: Number(node.getAttribute('width')),
      h: Number(node.getAttribute('height')),
    });
  }
  return frames;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Unable to load isometric atlas: ${src}`));
    image.src = ROOT + src;
  });
}

export function loadIsoAtlas() {
  if (atlas) return Promise.resolve(atlas);
  if (loading) return loading;
  if (typeof DOMParser === 'undefined' || typeof Image === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }

  loading = Promise.all([
    fetch(`${ROOT}cityTiles_sheet.xml`),
    fetch(`${ROOT}cityDetails_sheet.xml`),
    loadImage('cityTiles_sheet.png'),
    loadImage('cityDetails_sheet.png'),
  ])
    .then(async ([tilesResponse, detailsResponse, tilesImage, detailsImage]) => {
      if (!tilesResponse.ok || !detailsResponse.ok) {
        throw new Error('Unable to fetch isometric atlas metadata');
      }
      const [tilesXml, detailsXml] = await Promise.all([
        tilesResponse.text(),
        detailsResponse.text(),
      ]);
      atlas = {
        images: { cityTiles: tilesImage, cityDetails: detailsImage },
        frames: new Map([
          ...parseAtlas(tilesXml, 'cityTiles'),
          ...parseAtlas(detailsXml, 'cityDetails'),
        ]),
      };
      return atlas;
    })
    .catch((error) => {
      console.warn('RUN IT is using its palette fallback because the isometric atlas failed to load.', error);
      loading = null;
      return null;
    });
  return loading;
}

export function prepareIsoTint(names, tint, amount = 0.28) {
  if (!atlas || typeof document === 'undefined') return;
  for (const name of names) {
    const key = `${name}|${tint}|${amount}`;
    if (tintedFrames.has(key)) continue;
    const frame = atlas.frames.get(name);
    const image = atlas.images[name.startsWith('cityDetails_') ? 'cityDetails' : 'cityTiles'];
    if (!frame || !image) continue;

    const canvas = document.createElement('canvas');
    canvas.width = frame.w;
    canvas.height = frame.h;
    const context = canvas.getContext('2d');
    if (!context) continue;
    context.drawImage(image, frame.x, frame.y, frame.w, frame.h, 0, 0, frame.w, frame.h);
    context.globalCompositeOperation = 'source-atop';
    context.globalAlpha = amount;
    context.fillStyle = tint;
    context.fillRect(0, 0, frame.w, frame.h);
    tintedFrames.set(key, canvas);
  }
}

export function drawIso(g, name, x, y, scale = 1, tint = null) {
  if (!atlas || !g.drawImage) return false;
  const frame = atlas.frames.get(name);
  const image = atlas.images[name.startsWith('cityDetails_') ? 'cityDetails' : 'cityTiles'];
  if (!frame || !image) return false;

  const previousSmoothing = g.imageSmoothingEnabled;
  g.imageSmoothingEnabled = false;
  const tinted = tint && tintedFrames.get(`${name}|${tint}|0.28`);
  if (tinted) {
    g.drawImage(tinted, Math.round(x), Math.round(y), Math.round(frame.w * scale), Math.round(frame.h * scale));
  } else {
    g.drawImage(
      image,
      frame.x,
      frame.y,
      frame.w,
      frame.h,
      Math.round(x),
      Math.round(y),
      Math.round(frame.w * scale),
      Math.round(frame.h * scale),
    );
  }
  g.imageSmoothingEnabled = previousSmoothing;
  return true;
}
