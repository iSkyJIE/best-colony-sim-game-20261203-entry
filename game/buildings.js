// buildings.js — what can be built, what it costs, and what it does.
// Production chains: wood -> planks -> houses; food feeds colonists;
// stone builds the workshop and the mine's upgrades.

import { canBuildOn, tileCenter } from './map.js';
import { addLog, payCost, seasonEffect, seasonOf, showMessage } from './state.js';

export const BUILDINGS = {
  storehouse: {
    name: 'Storehouse', key: 'storehouse', cost: {},
    desc: 'Heart of the settlement. Workers bring wood, food, stone and planks here.',
    buildTime: 0, workers: 0, color: '#8a6d4b',
  },
  hut: {
    name: 'Woodcutter Hut', key: 'hut', cost: { wood: 10 },
    desc: 'Houses a woodcutter. They fell trees and haul the timber home.',
    buildTime: 8, workers: 1, color: '#7a5c3e',
  },
  farm: {
    name: 'Farm Plot', key: 'farm', cost: { wood: 8 },
    desc: 'A farmer sows and harvests it. Each harvest brings in food.',
    buildTime: 6, workers: 1, color: '#8a7a3a',
  },
  mine: {
    name: 'Stone Mine', key: 'mine', cost: { wood: 15, stone: 5 },
    desc: 'A miner cracks boulders here for stone, the bones of new buildings.',
    buildTime: 10, workers: 1, color: '#6f6f78',
  },
  house: {
    name: 'Cottage', key: 'house', cost: { wood: 20, stone: 10 },
    desc: 'A warm cottage. Shelters 2 more colonists and keeps morale up.',
    buildTime: 12, workers: 0, color: '#a8584a',
  },
  workshop: {
    name: 'Carpentry Workshop', key: 'workshop', cost: { wood: 15, stone: 15 },
    desc: 'A carpenter turns 4 wood into 2 planks. Planks build the finer things.',
    buildTime: 12, workers: 1, color: '#5a6b8a',
  },
  storage: {
    name: 'Granary', key: 'storage', cost: { wood: 12, planks: 4 },
    desc: 'Raises the storage cap by 150 so a good harvest never goes to waste.',
    buildTime: 8, workers: 0, color: '#b08a3e',
  },
};

export const BUILD_ORDER = ['hut', 'farm', 'mine', 'house', 'workshop', 'storage'];

export function costText(cost) {
  const parts = [];
  if (cost.wood) parts.push(`${cost.wood} wood`);
  if (cost.stone) parts.push(`${cost.stone} stone`);
  if (cost.food) parts.push(`${cost.food} food`);
  if (cost.planks) parts.push(`${cost.planks} planks`);
  return parts.length ? parts.join(' + ') : 'Free';
}

export function placeBuilding(state, type, tx, ty) {
  const def = BUILDINGS[type];
  if (!def) return null;
  if (!canBuildOn(state, tx, ty)) {
    showMessage(state, 'Nothing can be built there.');
    return null;
  }
  if (!payCost(state, def.cost)) {
    showMessage(state, `Not enough resources for a ${def.name}.`);
    return null;
  }
  const b = {
    id: state.nextBuildingId++,
    type, tx, ty,
    built: def.buildTime === 0 ? 1 : 0,
    buildTime: def.buildTime,
    crop: 0, // farm: 0..1 growth, 1 = ready to harvest
    progress: 0,
  };
  state.buildings.push(b);
  state.stats.built += 1;
  addLog(state, `A ${def.name} is being raised.`);
  return b;
}

export function storehouseOf(state) {
  return state.buildings.find((b) => b.type === 'storehouse') || null;
}

export function buildingCenter(b) {
  return tileCenter(b.tx, b.ty);
}

/** Construction sites slowly rise on their own; a builder at work speeds it. */
export function updateBuildings(state, dt) {
  for (const b of state.buildings) {
    if (b.built >= 1) continue;
    const def = BUILDINGS[b.type];
    const hasBuilder = state.colonists.some(
      (c) => c.job === 'builder' && c.workBuildingId === b.id && c.mode === 'work',
    );
    const rate = (hasBuilder ? 1 : 0.25) / def.buildTime;
    b.built = Math.min(1, b.built + rate * dt * state.speed);
    if (b.built >= 1) {
      addLog(state, `The ${def.name} is finished.`);
      state.floats.push({ x: b.tx * 48 + 24, y: b.ty * 48, text: 'Done!', color: '#2e7d32', ttl: 2 });
    }
  }
  // Farms grow while a farmer tends them, or slowly on their own in season.
  const effect = seasonEffect(seasonOf(state.day));
  for (const b of state.buildings) {
    if (b.type !== 'farm' || b.built < 1 || b.crop >= 1) continue;
    const tended = state.colonists.some(
      (c) => c.job === 'farmer' && c.workBuildingId === b.id && c.mode === 'work',
    );
    const growth = (tended ? 0.05 : 0.012) * effect.farmGrowth * dt * state.speed;
    b.crop = Math.min(1, b.crop + growth);
  }
}
