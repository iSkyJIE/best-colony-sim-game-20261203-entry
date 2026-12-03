// main.js — boots Hearthwick: the game loop, mouse and keyboard input, the
// demo states used for screenshots, and the glue between sim, render and UI.

import {
  createGameState, advanceTime, addLog, checkWinLose, seasonEffect, seasonOf,
} from './state.js';
import { generateTerrain, pixelToTile, tileCenter, regrowNature } from './map.js';
import { placeBuilding, updateBuildings } from './buildings.js';
import {
  createColonist, updateColonists, updateNeeds, updateArrivals, setJob,
} from './colonists.js';
import { drawGame } from './render.js';
import { buildUi, refreshHud, refreshLog, showBuildMenu } from './ui.js';
import { setMuted, sfx } from './audio.js';

const params = new URLSearchParams(location.search);
const DEMO = params.get('demo') ? Number(params.get('demo')) : 0;

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const state = createGameState(DEMO ? 20261203 : (Date.now() % 100000));
state.tiles = generateTerrain(state);
setupSettlement(state, DEMO);

buildUi(state, {
  onPickBuilding,
  onToggleBuild,
  onTogglePause,
  onToggleSound,
  onSetSpeed,
  onSetJob,
});

let last = performance.now();
let logTimer = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!state.paused && !state.over) {
    const daysPassed = advanceTime(state, dt);
    if (daysPassed > 0) onNewDay(daysPassed);
    updateBuildings(state, dt);
    updateColonists(state, dt);
    updateNeeds(state, dt);
    updateArrivals(state, dt);
    checkWinLose(state);
  }
  drawGame(ctx, state, seasonOf(state.day));
  refreshHud(state);
  logTimer += dt;
  if (logTimer > 0.5) { refreshLog(state); logTimer = 0; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---- the settlement's first morning ---------------------------------------

function setupSettlement(state, demo) {
  const cx = 10;
  const cy = 6;
  state.buildings.push({ id: state.nextBuildingId++, type: 'storehouse', tx: cx, ty: cy, built: 1, buildTime: 0, crop: 0, progress: 0 });
  const near = tileCenter(cx, cy);
  const starters = [
    ['Mira Solen', 'woodcutter'],
    ['Tomas Brindle', 'farmer'],
    ['Wren Alder', 'miner'],
    ['Kessa Marlowe', 'idle'],
  ];
  starters.forEach(([name, job], i) => {
    const c = createColonist(state, name, job, near.x - 40 + i * 26, near.y + 44);
    state.colonists.push(c);
  });
  addLog(state, 'Four settlers raised the storehouse on the meadow. Hearthwick begins.');
  if (demo) setupDemo(state, demo);
}

// ---- demo states: a busy mid-game settlement, for screenshots ------------

function setupDemo(state, demo) {
  const place = (type, tx, ty, built = 1, crop = 0) => {
    state.buildings.push({
      id: state.nextBuildingId++, type, tx, ty, built, buildTime: 12, crop, progress: 0,
    });
  };
  place('hut', 7, 5);
  place('farm', 10, 4, 1, 0.9);
  place('farm', 10, 7, 1, 0.35);
  place('mine', 12, 3);
  place('house', 7, 7);
  place('house', 8, 8);
  place('workshop', 11, 7);
  place('storage', 10, 3);
  place('house', 12, 8, 0.45); // still being raised — a builder works on it

  // Make sure the demo's work sites really hold a tree and boulders.
  state.tiles[5][5].type = 'forest';
  state.tiles[2][14].type = 'rock';
  state.tiles[2][15].type = 'rock';

  state.resources = { wood: 84, food: 63, stone: 47, planks: 22 };
  state.day = demo === 3 ? 23 : 16; // Autumn for 1-2, Winter for 3
  state.minutes = demo === 2 ? 510 : demo === 3 ? 1060 : 870; // 08:30 / 17:40 / 14:30
  state.speed = 1;
  state.colonists = [];

  const mk = (name, job, x, y) => {
    const c = createColonist(state, name, job, x, y);
    state.colonists.push(c);
    return c;
  };
  const at = (tx, ty, dx = 0, dy = 0) => {
    const p = tileCenter(tx, ty);
    return { x: p.x + dx, y: p.y + dy };
  };

  // Mira chops a tree by the woodcutter hut.
  let c = mk('Mira Solen', 'woodcutter', ...Object.values(at(5, 5, 0, 18)));
  c.mode = 'work'; c.workTimer = 1.2; c.workTarget = { tx: 5, ty: 5 }; c.workBuildingId = 2;
  c.task = 'Chopping a tree';
  // Tomas tends the ripe farm.
  c = mk('Tomas Brindle', 'farmer', ...Object.values(at(10, 4, 0, 14)));
  c.mode = 'work'; c.workTimer = 1.0; c.workBuildingId = 3;
  c.task = 'Harvesting the farm';
  // Wren cracks a boulder at the mine.
  c = mk('Wren Alder', 'miner', ...Object.values(at(14, 2, 0, 16)));
  c.mode = 'work'; c.workTimer = 1.6; c.workTarget = { tx: 14, ty: 2 }; c.workBuildingId = 5;
  c.task = 'Cracking a boulder';
  // Kessa saws planks in the workshop.
  c = mk('Kessa Marlowe', 'carpenter', ...Object.values(at(11, 7, 0, 14)));
  c.mode = 'work'; c.workTimer = 2.4; c.workBuildingId = 8;
  c.task = 'Sawing planks';
  // Odo raises the new cottage.
  c = mk('Odo Fenwick', 'builder', ...Object.values(at(12, 8, 0, 14)));
  c.mode = 'work'; c.workTimer = 0.8; c.workBuildingId = 10;
  c.task = 'Building the cottage';
  // Pell hauls timber home.
  c = mk('Pell Rook', 'woodcutter', ...Object.values(at(9, 6, 6, 10)));
  c.mode = 'carry'; c.carryRes = 'wood'; c.carryAmt = 6;
  c.destX = at(10, 6).x; c.destY = at(10, 6).y + 14;
  c.task = 'Hauling timber';
  // Sable hauls the harvest.
  c = mk('Sable Quinn', 'farmer', ...Object.values(at(9, 7, -4, 8)));
  c.mode = 'carry'; c.carryRes = 'food'; c.carryAmt = 8;
  c.destX = at(10, 6).x; c.destY = at(10, 6).y + 14;
  c.task = 'Hauling the harvest';
  // Jory walks to the rocks.
  c = mk('Jory Hale', 'miner', ...Object.values(at(13, 4, 0, 0)));
  c.mode = 'walk'; c.destX = at(14, 2).x; c.destY = at(14, 2).y + 16;
  c.workTarget = { tx: 14, ty: 2 }; c.workBuildingId = 5;
  c.task = 'Cracking a boulder';

  addLog(state, 'The harvest is coming in and the new cottage rises.');
  addLog(state, 'A trader passed through and left word of a cold winter ahead.');
  addLog(state, 'Mira felled the old oak by the west wood.');
  if (demo === 1 && params.get('menu') !== '0') {
    state.placing = 'house';
    showBuildMenu(true);
  }
  if (demo === 2) {
    state.selectedId = state.colonists[0].id;
  }
}

function onNewDay(days) {
  for (let i = 0; i < days; i++) regrowNature(state, seasonEffect(seasonOf(state.day)));
  addLog(state, `Day ${state.day} dawns over Hearthwick.`);
}

// ---- input ----------------------------------------------------------------

function onPickBuilding(type) {
  if (state.placing === type) {
    state.placing = null;
    showBuildMenu(false);
    return;
  }
  state.placing = type;
  showBuildMenu(true);
  sfx.click();
}

function onToggleBuild() {
  const open = !document.getElementById('build-menu').classList.contains('open');
  showBuildMenu(open);
  if (!open) state.placing = null;
}

function onTogglePause() {
  state.paused = !state.paused;
  sfx.click();
}

function onToggleSound() {
  state.muted = !state.muted;
  setMuted(state.muted);
  sfx.click();
}

function onSetSpeed(s) {
  state.speed = s;
  state.paused = false;
  sfx.click();
}

function onSetJob(job) {
  const sel = state.colonists.find((c) => c.id === state.selectedId);
  if (!sel) return;
  setJob(state, sel, job);
  sfx.click();
}

canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * (canvas.width / r.width);
  const y = (e.clientY - r.top) * (canvas.height / r.height);
  state.hoverTile = pixelToTile(x, y);
});

canvas.addEventListener('mouseleave', () => { state.hoverTile = null; });

canvas.addEventListener('click', (e) => {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * (canvas.width / r.width);
  const y = (e.clientY - r.top) * (canvas.height / r.height);
  if (state.placing) {
    const { tx, ty } = pixelToTile(x, y);
    const b = placeBuilding(state, state.placing, tx, ty);
    if (b) {
      sfx.build();
      state.placing = null;
      showBuildMenu(false);
    }
    return;
  }
  // Select a colonist near the click, or order the selected one to walk.
  let best = null;
  let bestD = 22;
  for (const c of state.colonists) {
    const d = Math.hypot(c.x - x, c.y - y);
    if (d < bestD) { bestD = d; best = c; }
  }
  if (best) {
    state.selectedId = best.id;
    sfx.click();
    return;
  }
  const sel = state.colonists.find((c) => c.id === state.selectedId);
  if (sel) {
    sel.destX = x; sel.destY = y;
    sel.mode = 'walk';
    sel.wandering = true;
    sel.task = 'Going where told';
    sfx.click();
    return;
  }
  state.selectedId = null;
});

document.addEventListener('keydown', (e) => {
  if (e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); onTogglePause(); }
  else if (e.key === 'b' || e.key === 'B') onToggleBuild();
  else if (e.key === '1') onSetSpeed(1);
  else if (e.key === '2') onSetSpeed(2);
  else if (e.key === '3') onSetSpeed(3);
  else if (e.key === 'Escape') {
    state.placing = null;
    state.selectedId = null;
    showBuildMenu(false);
  }
});

// Expose the state for play-testing and debugging in the console.
window.__hearthwick = { state };
