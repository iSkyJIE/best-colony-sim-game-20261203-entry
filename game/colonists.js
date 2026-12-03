// colonists.js — the people of Hearthwick. Each colonist walks to a job,
// works with a visible swing, carries the yield home, eats, rests, and can
// lose heart and leave if the settlement fails them.

import { TILE, FIRST_NAMES, LAST_NAMES } from './state.js';
import {
  DAY_SECONDS, addLog, addResource, housingCapacity, isNight, showMessage, seasonEffect, seasonOf,
} from './state.js';
import { buildingCenter, storehouseOf } from './buildings.js';
import { nearestTileOf, randomGrassNear, tileCenter } from './map.js';

export const JOB_LABELS = {
  woodcutter: 'Woodcutter',
  farmer: 'Farmer',
  miner: 'Miner',
  carpenter: 'Carpenter',
  builder: 'Builder',
  idle: 'Idle',
};

const SKIN = ['#f2c89b', '#e8b07e', '#d99a63', '#c98a54'];
const SHIRT = ['#5a7d5a', '#7d5a5a', '#5a6b8a', '#8a7a4a', '#6b5a8a', '#4a7d7d', '#8a4a6b', '#3e6b4a'];

export function createColonist(state, name, job, x, y) {
  const n = state.nextColonistId++;
  const c = {
    id: n,
    name,
    job: job || 'idle',
    x, y,
    destX: x, destY: y,
    mode: 'idle', // idle | walk | work | carry | rest | leaving
    task: 'Looking around',
    workTimer: 0,
    workTarget: null, // {tx, ty} tile being worked
    workBuildingId: null,
    carryRes: null,
    carryAmt: 0,
    hunger: 80 + Math.floor(state.rng() * 20),
    energy: 80 + Math.floor(state.rng() * 20),
    morale: 75 + Math.floor(state.rng() * 20),
    unhappyDays: 0,
    swing: 0,
    bob: 0,
    color: SHIRT[(n - 1) % SHIRT.length],
    skin: SKIN[(n - 1) % SKIN.length],
  };
  return c;
}

export function nextColonistName(state) {
  const used = new Set(state.colonists.map((c) => c.name.split(' ')[0]));
  for (let i = 0; i < 40; i++) {
    const f = FIRST_NAMES[Math.floor(state.rng() * FIRST_NAMES.length)];
    if (!used.has(f)) return `${f} ${LAST_NAMES[Math.floor(state.rng() * LAST_NAMES.length)]}`;
  }
  return `Newcomer ${state.nextColonistId}`;
}

export function setJob(state, colonist, job) {
  colonist.job = job;
  colonist.mode = 'idle';
  colonist.workTarget = null;
  colonist.workBuildingId = null;
  colonist.task = job === 'idle' ? 'Resting' : `Heading to work`;
  addLog(state, `${colonist.name} is now a ${JOB_LABELS[job]}.`);
}

/** Pick the building a colonist of this job should work at. */
function jobBuilding(state, colonist) {
  const want = { woodcutter: 'hut', farmer: 'farm', miner: 'mine', carpenter: 'workshop' }[colonist.job];
  if (!want) return null;
  const options = state.buildings.filter((b) => b.type === want && b.built >= 1);
  if (!options.length) return null;
  // Fewest workers on it wins, so labour spreads out.
  options.sort((a, b) => {
    const wa = state.colonists.filter((c) => c.workBuildingId === a.id).length;
    const wb = state.colonists.filter((c) => c.workBuildingId === b.id).length;
    return wa - wb;
  });
  return options[0];
}

function walkToward(c, dt, speedPx) {
  const dx = c.destX - c.x;
  const dy = c.destY - c.y;
  const d = Math.hypot(dx, dy);
  if (d < 3) { c.x = c.destX; c.y = c.destY; return true; }
  const step = Math.min(d, speedPx * dt);
  c.x += (dx / d) * step;
  c.y += (dy / d) * step;
  c.bob += dt * 10;
  return false;
}

function startCarry(c, res, amt, label) {
  c.carryRes = res;
  c.carryAmt = amt;
  c.mode = 'carry';
  c.task = label;
  const store = storehouseOf(c._state);
  if (store) {
    const p = buildingCenter(store);
    c.destX = p.x + (c._state.rng() * 20 - 10);
    c.destY = p.y + 14;
  }
}

function deposit(c) {
  const state = c._state;
  if (c.carryRes && c.carryAmt > 0) {
    const gained = addResource(state, c.carryRes, c.carryAmt);
    state.floats.push({ x: c.x, y: c.y - 26, text: `+${gained} ${c.carryRes}`, color: '#2e7d32', ttl: 1.6 });
    if (c.carryRes === 'wood') state.stats.chopped += c.carryAmt;
    if (c.carryRes === 'food') state.stats.harvested += c.carryAmt;
    if (c.carryRes === 'stone') state.stats.mined += c.carryAmt;
  }
  c.carryRes = null;
  c.carryAmt = 0;
  c.mode = 'idle';
  c.task = 'Heading back to work';
}

function burst(state, x, y, color, n = 5) {
  for (let i = 0; i < n; i++) {
    state.particles.push({
      x, y,
      vx: (state.rng() * 2 - 1) * 40,
      vy: -20 - state.rng() * 40,
      ttl: 0.6 + state.rng() * 0.4,
      color,
      size: 2 + state.rng() * 2,
    });
  }
}

function updateColonist(state, c, dt) {
  c._state = state;
  const speed = 62 * state.speed;
  c.swing = Math.max(0, c.swing - dt * 4);

  // Night: everyone goes home to rest unless already carrying.
  if (isNight(state) && c.mode !== 'carry' && c.mode !== 'leaving' && c.energy < 95) {
    if (c.mode !== 'rest') {
      c.mode = 'rest';
      c.task = 'Sleeping';
      const home = state.buildings.find((b) => b.type === 'house' && b.built >= 1)
        || storehouseOf(state);
      if (home) {
        const p = buildingCenter(home);
        c.destX = p.x; c.destY = p.y + 10;
      }
    }
    if (c.mode === 'rest') {
      if (!walkToward(c, dt, speed)) return;
      c.energy = Math.min(100, c.energy + 14 * dt * state.speed);
      c.hunger = Math.max(0, c.hunger - 1.5 * dt * state.speed);
      if (c.energy >= 99 || !isNight(state)) { c.mode = 'idle'; c.task = 'Waking up'; }
      return;
    }
  }

  if (c.mode === 'leaving') {
    c.destX = -40; c.destY = c.y;
    if (walkToward(c, dt, speed)) {
      state.colonists = state.colonists.filter((o) => o.id !== c.id);
      state.stats.left += 1;
      addLog(state, `${c.name} left Hearthwick for good.`);
    }
    return;
  }

  if (c.mode === 'walk') {
    if (walkToward(c, dt, speed)) {
      if (c.wandering) {
        c.mode = 'idle';
        c.task = c.job === 'idle' ? 'Resting' : 'Waiting for work';
      } else {
        c.mode = 'work';
        c.workTimer = 0;
      }
    }
    return;
  }

  if (c.mode === 'carry') {
    if (walkToward(c, dt, speed)) deposit(c);
    return;
  }

  if (c.mode === 'work') {
    c.workTimer += dt * state.speed;
    c.swing = 1;
    c.energy = Math.max(0, c.energy - 1.2 * dt * state.speed);
    const done = finishWork(state, c);
    if (done) return;
    // Still working: keep the swing going with a work tick each second.
    if (c.workTimer > 1 && Math.floor(c.workTimer * 2) !== Math.floor((c.workTimer - dt * state.speed) * 2)) {
      workTick(state, c);
    }
    return;
  }

  // idle: find something to do for the job.
  assignWork(state, c);
}

function workTick(state, c) {
  if (!c.workTarget) return;
  const p = tileCenter(c.workTarget.tx, c.workTarget.ty);
  if (c.job === 'woodcutter') burst(state, p.x, p.y, '#8a6d3b', 4);
  if (c.job === 'miner') burst(state, p.x, p.y, '#9a9aa2', 4);
  if (c.job === 'farmer') burst(state, p.x, p.y, '#7da05a', 3);
}

function finishWork(state, c) {
  const job = c.job;
  if (job === 'woodcutter' && c.workTimer >= 2.5) {
    const t = c.workTarget;
    if (t && state.tiles[t.ty] && state.tiles[t.ty][t.tx].type === 'forest') {
      state.tiles[t.ty][t.tx].type = 'grass';
      burst(state, c.x, c.y - 10, '#6b8e4e', 8);
    }
    startCarry(c, 'wood', 6, 'Hauling timber');
    return true;
  }
  if (job === 'miner' && c.workTimer >= 3) {
    const t = c.workTarget;
    if (t && state.tiles[t.ty] && state.tiles[t.ty][t.tx].type === 'rock') {
      state.tiles[t.ty][t.tx].type = 'grass';
      burst(state, c.x, c.y - 10, '#8a8a92', 8);
    }
    startCarry(c, 'stone', 5, 'Hauling stone');
    return true;
  }
  if (job === 'farmer' && c.workTimer >= 2) {
    const b = state.buildings.find((x) => x.id === c.workBuildingId);
    if (b && b.crop >= 1) {
      b.crop = 0;
      const effect = seasonEffect(seasonOf(state.day));
      const yieldAmt = effect.berryYield === 0 ? 6 : 8;
      burst(state, c.x, c.y - 10, '#d9a441', 8);
      startCarry(c, 'food', yieldAmt, 'Hauling the harvest');
      return true;
    }
    // Crop not ready: keep tending.
    c.workTimer = 0;
    return false;
  }
  if (job === 'carpenter' && c.workTimer >= 4) {
    if (state.resources.wood >= 4) {
      state.resources.wood -= 4;
      burst(state, c.x, c.y - 10, '#b08a3e', 6);
      startCarry(c, 'planks', 2, 'Hauling planks');
      return true;
    }
    c.task = 'Waiting for wood';
    c.workTimer = 0;
    return false;
  }
  if (job === 'builder' && c.workTimer >= 1.5) {
    const b = state.buildings.find((x) => x.id === c.workBuildingId);
    if (!b || b.built >= 1) { c.mode = 'idle'; c.workBuildingId = null; return true; }
    burst(state, c.x, c.y - 10, '#c9a227', 4);
    c.workTimer = 0;
    return false;
  }
  return false;
}

function assignWork(state, c) {
  c.wandering = false;
  const job = c.job;
  if (job === 'builder') {
    const site = state.buildings.find((b) => b.built < 1);
    if (site) {
      c.workBuildingId = site.id;
      const p = buildingCenter(site);
      c.destX = p.x; c.destY = p.y + 12;
      c.mode = 'walk';
      c.task = `Building the ${site.type === 'house' ? 'cottage' : site.type}`;
      return;
    }
    c.task = 'Nothing to build';
    wander(state, c);
    return;
  }
  if (job === 'woodcutter' || job === 'miner') {
    const type = job === 'woodcutter' ? 'forest' : 'rock';
    const b = jobBuilding(state, c);
    if (!b) { c.task = 'Needs a ' + (job === 'woodcutter' ? 'woodcutter hut' : 'mine'); wander(state, c); return; }
    c.workBuildingId = b.id;
    const t = nearestTileOf(state, type, c.x, c.y);
    if (!t) { c.task = `No ${type === 'forest' ? 'trees' : 'boulders'} left`; wander(state, c); return; }
    c.workTarget = t;
    const p = tileCenter(t.tx, t.ty);
    c.destX = p.x; c.destY = p.y + 16;
    c.mode = 'walk';
    c.task = job === 'woodcutter' ? 'Chopping a tree' : 'Cracking a boulder';
    return;
  }
  if (job === 'farmer') {
    const b = jobBuilding(state, c);
    if (!b) { c.task = 'Needs a farm plot'; wander(state, c); return; }
    c.workBuildingId = b.id;
    const p = buildingCenter(b);
    c.destX = p.x; c.destY = p.y + 12;
    c.mode = 'walk';
    c.task = b.crop >= 1 ? 'Harvesting the farm' : 'Tending the crops';
    return;
  }
  if (job === 'carpenter') {
    const b = jobBuilding(state, c);
    if (!b) { c.task = 'Needs a workshop'; wander(state, c); return; }
    c.workBuildingId = b.id;
    const p = buildingCenter(b);
    c.destX = p.x; c.destY = p.y + 12;
    c.mode = 'walk';
    c.task = 'Sawing planks';
    return;
  }
  // idle
  c.task = 'Resting';
  wander(state, c);
}

function wander(state, c) {
  if (c.mode === 'walk') return;
  const p = randomGrassNear(state, c.x, c.y, 3);
  c.destX = p.x; c.destY = p.y;
  c.mode = 'walk';
  c.wandering = true;
  c.workTarget = null;
}

/** Meals, morale, newcomers and departures — the needs that pull at each other. */
export function updateNeeds(state, dt) {
  const hour = Math.floor(state.minutes / 60) % 24;
  // Breakfast at 08:00, supper at 18:00.
  if (hour === 8 && !state.mealDoneToday.breakfast) {
    state.mealDoneToday.breakfast = true;
    feedColonists(state, 'breakfast');
  }
  if (hour === 18 && !state.mealDoneToday.supper) {
    state.mealDoneToday.supper = true;
    feedColonists(state, 'supper');
  }
  for (const c of [...state.colonists]) {
    c.hunger = Math.max(0, c.hunger - 0.55 * dt * state.speed);
    const housed = state.colonists.length <= housingCapacity(state);
    if (c.hunger < 25) c.morale = Math.max(0, c.morale - 1.5 * dt * state.speed);
    else if (housed && c.energy > 50) c.morale = Math.min(100, c.morale + 0.8 * dt * state.speed);
    if (!housed) c.morale = Math.max(0, c.morale - 1.0 * dt * state.speed);
    if (c.morale <= 0) {
      c.unhappyDays += dt * state.speed / DAY_SECONDS;
      if (c.unhappyDays > 0.5 && c.mode !== 'leaving') {
        c.mode = 'leaving';
        c.task = 'Leaving Hearthwick…';
        showMessage(state, `${c.name} has had enough and is leaving!`);
        addLog(state, `${c.name} lost heart and is walking away.`);
      }
    } else {
      c.unhappyDays = 0;
    }
  }
}

function feedColonists(state, meal) {
  let fed = 0;
  let hungry = 0;
  for (const c of state.colonists) {
    if (state.resources.food >= 1) {
      state.resources.food -= 1;
      c.hunger = Math.min(100, c.hunger + 35);
      fed++;
    } else {
      hungry++;
      c.hunger = Math.max(0, c.hunger - 20);
      c.morale = Math.max(0, c.morale - 12);
    }
  }
  if (hungry > 0) {
    showMessage(state, `No food for ${meal}! ${hungry} colonist${hungry > 1 ? 's go' : ' goes'} hungry.`, 5);
    addLog(state, `The storehouse was empty at ${meal} — ${hungry} went hungry.`);
  } else if (fed > 0) {
    addLog(state, `${meal === 'breakfast' ? 'Breakfast' : 'Supper'} served: ${fed} colonists ate.`);
  }
}

/** A newcomer walks in when there is room, food to spare and hope in the air. */
export function updateArrivals(state, dt) {
  if (state.colonists.length >= housingCapacity(state)) return;
  if (state.resources.food < 20) return;
  state.immigrantIn -= (dt * state.speed) / DAY_SECONDS;
  if (state.immigrantIn > 0) return;
  state.immigrantIn = 3 + state.rng() * 2;
  const store = storehouseOf(state);
  const p = store ? buildingCenter(store) : { x: 480, y: 288 };
  const name = nextColonistName(state);
  const c = createColonist(state, name, 'idle', p.x - 60, p.y + 40);
  c.task = 'Just arrived';
  state.colonists.push(c);
  state.stats.arrived += 1;
  addLog(state, `${name} arrived, drawn by the smoke of Hearthwick's chimneys.`);
  showMessage(state, `${name} has joined the colony!`);
}

export function updateColonists(state, dt) {
  for (const c of [...state.colonists]) updateColonist(state, c, dt);
  // Particles and floating texts age out.
  for (const p of state.particles) {
    p.ttl -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 120 * dt;
  }
  state.particles = state.particles.filter((p) => p.ttl > 0);
  for (const f of state.floats) { f.ttl -= dt; f.y -= 18 * dt; }
  state.floats = state.floats.filter((f) => f.ttl > 0);
}
