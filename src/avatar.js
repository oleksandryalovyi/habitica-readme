// Builds a self-contained SVG of a Habitica avatar from the public sprite assets.
// Layer order mirrors Habitica's own avatar.vue component.

import { PNG } from "pngjs";

const SPRITES_URL = "https://habitica-assets.s3.amazonaws.com/mobileApp/images";

// Avatar box used by Habitica's website.
const BOX_WIDTH = 141;
const BOX_HEIGHT = 147;
const SPRITE_X = 24; // left margin of the 90x90 character area
const SPRITE_Y = 24; // top padding (0 when riding a mount)

// Sprites that Habitica's sprites.css shifts by hand.
const SPRITE_OFFSETS = {
  weapon_special_0: [-3, -18],
  head_special_0: [-3, -18],
  weapon_special_critical: [-12, 12],
  weapon_special_1: [-12, 0],
  head_special_1: [0, 3],
};

const spriteCache = new Map();

/** Bounding box of the non-transparent pixels, or null for an empty image. */
function opaqueBounds({ width, height, data }) {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 0) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

async function loadSprite(name) {
  if (spriteCache.has(name)) return spriteCache.get(name);
  const promise = (async () => {
    const res = await fetch(`${SPRITES_URL}/${encodeURIComponent(name)}.png`);
    // Missing sprites (e.g. "no hair", "no armor") are normal: S3 answers 403/404.
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    // PNG header: width and height are big-endian ints at bytes 16 and 20.
    if (buf.length < 24 || buf.toString("ascii", 1, 4) !== "PNG") return null;
    const png = PNG.sync.read(buf);
    return {
      name,
      width: png.width,
      height: png.height,
      data: buf.toString("base64"),
      opaque: opaqueBounds(png),
    };
  })();
  spriteCache.set(name, promise);
  return promise;
}

/**
 * Returns the ordered list of { name, x, y } layers (bottom first) for a
 * user object as returned by Habitica's `GET /api/v3/user`.
 */
export function getLayers(user, { showBackground, showPetMount } = {}) {
  const { preferences = {}, items = {}, stats = {} } = user;
  const hair = preferences.hair || {};
  const buffs = stats.buffs || {};
  const gearSet = items.gear?.[preferences.costume ? "costume" : "equipped"] || {};
  const gear = (slot) => gearSet[slot];

  const mount = showPetMount ? items.currentMount : null;
  const pet = showPetMount ? items.currentPet : null;

  const originX = SPRITE_X;
  const originY = mount ? 0 : SPRITE_Y;
  const layers = [];
  const add = (name, dx = 0, dy = 0) => {
    if (!name) return;
    const [ox, oy] = SPRITE_OFFSETS[name] || [0, 0];
    layers.push({ name, x: originX + dx + ox, y: originY + dy + oy });
  };

  if (showBackground && preferences.background) {
    layers.push({ name: `background_${preferences.background}`, x: 0, y: 0 });
  }

  if (mount) add(`Mount_Body_${mount}`, 0, 18);

  const visualBuffs = {
    snowball: `avatar_snowball_${stats.class}`,
    spookySparkles: "ghost",
    shinySeed: `avatar_floral_${stats.class}`,
    seafoam: "seafoam_star",
  };
  let hasVisualBuff = false;
  for (const [buff, sprite] of Object.entries(visualBuffs)) {
    if (buffs[buff]) {
      hasVisualBuff = true;
      add(sprite);
    }
  }

  // Habitica always draws the hair flower, even under a visual buff.
  add(`hair_flower_${hair.flower}`);

  if (!hasVisualBuff) {
    const size = preferences.size || "slim";
    add(`chair_${preferences.chair}`);
    add(gear("back"));
    add(`skin_${preferences.skin}${preferences.sleep ? "_sleep" : ""}`);
    add(`${size}_shirt_${preferences.shirt}`);
    add("head_0");
    add(gear("armor") && `${size}_${gear("armor")}`);
    for (const slot of ["bangs", "base", "mustache", "beard"]) {
      add(`hair_${slot}_${hair[slot]}_${hair.color}`);
    }
    add(gear("body"));
    add(gear("eyewear"));
    add(gear("head"));
    add(gear("headAccessory"));
    add(`hair_flower_${hair.flower}`);
    add(gear("shield"));
    add(gear("weapon"));
  }

  if (mount) add(`Mount_Head_${mount}`, 0, 18);

  if (pet) {
    // Pets sit in the bottom-left corner of the avatar box.
    layers.push({ name: `Pet-${pet}`, x: 0, y: null });
  }

  return layers;
}

/**
 * Renders the avatar as an SVG string, cropped to the visible pixels (a
 * background, when shown, keeps the full avatar box). Returns null if no sprite
 * could be loaded.
 */
export async function renderAvatarSvg(user, options = {}) {
  const layers = getLayers(user, options);
  const sprites = await Promise.all(layers.map((l) => loadSprite(l.name)));

  const placed = [];
  layers.forEach((layer, i) => {
    const sprite = sprites[i];
    if (!sprite) return;
    const y = layer.y === null ? BOX_HEIGHT - sprite.height : layer.y;
    placed.push({ sprite, x: layer.x, y });
  });
  if (placed.length === 0) return null;

  const hasBackground = placed.some((p) => p.sprite.name.startsWith("background_"));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const { sprite, x, y } of placed) {
    // With a background, keep the full sprite rectangles; otherwise only visible pixels.
    const box = hasBackground
      ? { x0: 0, y0: 0, x1: sprite.width, y1: sprite.height }
      : sprite.opaque;
    if (!box) continue;
    minX = Math.min(minX, x + box.x0);
    minY = Math.min(minY, y + box.y0);
    maxX = Math.max(maxX, x + box.x1);
    maxY = Math.max(maxY, y + box.y1);
  }
  if (!Number.isFinite(minX)) return null;

  const width = maxX - minX;
  const height = maxY - minY;
  const images = placed.map(
    ({ sprite, x, y }) =>
      `<image x="${x}" y="${y}" width="${sprite.width}" height="${sprite.height}" href="data:image/png;base64,${sprite.data}"/>`,
  );
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${minX} ${minY} ${width} ${height}" style="image-rendering:pixelated" shape-rendering="crispEdges">`,
    "<!-- Habitica art assets are CC BY-NC-SA 3.0, (c) HabitRPG: https://github.com/HabitRPG/habitica/blob/develop/LICENSE -->",
    ...images,
    "</svg>",
    "",
  ].join("\n");
}
