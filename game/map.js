// map.js — terrain: a seeded meadow with woods, rocks, berry bushes and a
// pond. Tiles are the ground truth for walking, gathering and building.

import { COLS, ROWS, TILE } from './state.js';

export const TILE_TYPES = {
  grass: { walk: true, build: true },
  forest: { walk: false, build: false },
  rock: { walk: false, build: false },
  berry: { walk: false, build: false },
  pond: { walk: false, build: false },
};

export function generateTerrain(state) {
  const rng = state.rng;
  const tiles = [];
  for (let y = 0; y < ROWS; y++) {
    const row = [];
    for (let x = 0; x < COLS; x++) {
      row.push({ type: 'grass', variant: Math.floor(rng() * 3), growth: 0 });
    }
    tiles.push(row);
  }
  const cx = Math.floor(COLS / 2);
  const cy = Math.floor(ROWS / 2);
  const clearOfCenter = (x, y) => Math.abs(x - cx) + Math.abs(y - cy) > 3;

  // A pond in the north-west corner.
  const pond = [[2, 1], [3, 1], [2, 2], [3, 2], [4, 1], [2, 3]];
  for (const [x, y] of pond) tiles[y][x].type = 'pond';

  // Forest clusters: west edge and south-east.
  const scatter = (type, count, near) => {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < 600) {
      guard++;
      const x = Math.floor(rng() * COLS);
      const y = Math.floor(rng() * ROWS);
      if (!clearOfCenter(x, y)) continue;
      if (near && Math.abs(x - near[0]) + Math.abs(y - near[1]) > 5) continue;
      if (tiles[y][x].type !== 'grass') continue;
      tiles[y][x].type = type;
      placed++;
    }
  };
  scatter('forest', 16, [2, 8]);
  scatter('forest', 10, [17, 9]);
  scatter('rock', 8, [17, 3]);
  scatter('rock', 4, [3, 10]);
  scatter('berry', 7, [12, 2]);
  scatter('berry', 5, [6, 9]);
  return tiles;
}

export function tileAt(state, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return null;
  return state.tiles[ty][tx];
}

export function tileCenter(tx, ty) {
  return { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 };
}

export function pixelToTile(px, py) {
  return { tx: Math.floor(px / TILE), ty: Math.floor(py / TILE) };
}

export function buildingAt(state, tx, ty) {
  return state.buildings.find((b) => b.tx === tx && b.ty === ty) || null;
}

export function canBuildOn(state, tx, ty) {
  const tile = tileAt(state, tx, ty);
  if (!tile || tile.type !== 'grass') return false;
  return !buildingAt(state, tx, ty);
}

/** Nearest tile of a type to a pixel position (Manhattan, with a little jitter). */
export function nearestTileOf(state, type, x, y, maxDist = 30) {
  let best = null;
  let bestD = Infinity;
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      if (state.tiles[ty][tx].type !== type) continue;
      const c = tileCenter(tx, ty);
      const d = Math.abs(c.x - x) + Math.abs(c.y - y) + state.rng() * 20;
      if (d < bestD) { bestD = d; best = { tx, ty }; }
    }
  }
  return best;
}

/** A free grass tile near a pixel position, for wandering and resting. */
export function randomGrassNear(state, x, y, radiusTiles = 4) {
  const { tx, ty } = pixelToTile(x, y);
  for (let tries = 0; tries < 24; tries++) {
    const nx = tx + Math.floor((state.rng() * 2 - 1) * radiusTiles);
    const ny = ty + Math.floor((state.rng() * 2 - 1) * radiusTiles);
    const tile = tileAt(state, nx, ny);
    if (tile && tile.type === 'grass' && !buildingAt(state, nx, ny)) {
      return tileCenter(nx, ny);
    }
  }
  return tileCenter(Math.max(0, Math.min(COLS - 1, tx)), Math.max(0, Math.min(ROWS - 1, ty)));
}

/** Each new day, a few trees and berries regrow somewhere on the meadow. */
export function regrowNature(state, effect) {
  const tries = Math.round(3 * effect.treeRegrow);
  for (let i = 0; i < tries; i++) {
    const tx = Math.floor(state.rng() * COLS);
    const ty = Math.floor(state.rng() * ROWS);
    const tile = state.tiles[ty][tx];
    if (tile.type !== 'grass' || buildingAt(state, tx, ty)) continue;
    tile.type = state.rng() < 0.7 ? 'forest' : 'berry';
  }
}
