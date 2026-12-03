// render.js — everything drawn on the canvas: the meadow, the pond and woods,
// every building with a shape that reads at a glance, and the colonists with
// their names and tasks over their heads.

import { TILE, COLS, ROWS, MAP_W, MAP_H, isNight } from './state.js';
import { BUILDINGS, buildingCenter } from './buildings.js';
import { buildingAt, tileCenter } from './map.js';

const GRASS = {
  Spring: ['#7fae56', '#77a54e', '#86b45e'],
  Summer: ['#6da344', '#65a03e', '#74aa4c'],
  Autumn: ['#a8a05a', '#9d9550', '#b0a863'],
  Winter: ['#b9c4b4', '#b0bcab', '#c2cdc0'],
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawGame(ctx, state, season) {
  drawGround(ctx, state, season);
  drawBuildings(ctx, state);
  drawColonists(ctx, state);
  drawParticles(ctx, state);
  drawPlacement(ctx, state);
  if (isNight(state)) drawNight(ctx, state);
  drawFloats(ctx, state);
}

function drawGround(ctx, state, season) {
  const palette = GRASS[season];
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const tile = state.tiles[ty][tx];
      const x = tx * TILE;
      const y = ty * TILE;
      if (tile.type === 'pond') {
        ctx.fillStyle = '#5d9ec4';
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = '#7db8d8';
        ctx.fillRect(x + 8, y + 14, 20, 3);
        ctx.fillRect(x + 16, y + 30, 18, 3);
        continue;
      }
      ctx.fillStyle = palette[tile.variant % 3];
      ctx.fillRect(x, y, TILE, TILE);
      // A few grass blades for texture.
      ctx.strokeStyle = 'rgba(0,0,0,0.08)';
      ctx.beginPath();
      ctx.moveTo(x + 10 + tile.variant * 6, y + 30);
      ctx.lineTo(x + 12 + tile.variant * 6, y + 22);
      ctx.moveTo(x + 30, y + 34);
      ctx.lineTo(x + 32, y + 26);
      ctx.stroke();
      if (tile.type === 'forest') drawTree(ctx, x + TILE / 2, y + TILE / 2, 1);
      if (tile.type === 'rock') drawRock(ctx, x + TILE / 2, y + TILE / 2);
      if (tile.type === 'berry') drawBerryBush(ctx, x + TILE / 2, y + TILE / 2);
    }
  }
  // A soft border around the meadow.
  ctx.strokeStyle = '#4a3b28';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, MAP_W - 3, MAP_H - 3);
}

export function drawTree(ctx, x, y, scale) {
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(x - 2 * scale, y + 6 * scale, 4 * scale, 8 * scale);
  ctx.fillStyle = '#3e7a34';
  ctx.beginPath();
  ctx.moveTo(x, y - 18 * scale);
  ctx.lineTo(x - 12 * scale, y + 6 * scale);
  ctx.lineTo(x + 12 * scale, y + 6 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#4c8f3f';
  ctx.beginPath();
  ctx.moveTo(x, y - 24 * scale);
  ctx.lineTo(x - 9 * scale, y - 4 * scale);
  ctx.lineTo(x + 9 * scale, y - 4 * scale);
  ctx.closePath();
  ctx.fill();
}

function drawRock(ctx, x, y) {
  ctx.fillStyle = '#8d8d96';
  ctx.beginPath();
  ctx.moveTo(x - 13, y + 10);
  ctx.lineTo(x - 10, y - 8);
  ctx.lineTo(x + 4, y - 13);
  ctx.lineTo(x + 14, y + 2);
  ctx.lineTo(x + 10, y + 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a9a9b2';
  ctx.beginPath();
  ctx.moveTo(x - 8, y - 6);
  ctx.lineTo(x + 2, y - 11);
  ctx.lineTo(x + 8, y - 2);
  ctx.lineTo(x - 2, y + 4);
  ctx.closePath();
  ctx.fill();
}

function drawBerryBush(ctx, x, y) {
  ctx.fillStyle = '#4a7a3a';
  ctx.beginPath();
  ctx.arc(x - 8, y + 6, 9, 0, Math.PI * 2);
  ctx.arc(x + 8, y + 6, 9, 0, Math.PI * 2);
  ctx.arc(x, y - 2, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d94f6b';
  for (const [bx, by] of [[-8, 0], [6, -4], [2, 8], [-2, -8]]) {
    ctx.beginPath();
    ctx.arc(x + bx, y + by, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBuildings(ctx, state) {
  for (const b of state.buildings) drawBuilding(ctx, state, b);
}

function drawBuilding(ctx, state, b) {
  const def = BUILDINGS[b.type];
  const x = b.tx * TILE;
  const y = b.ty * TILE;
  ctx.save();
  // Soft shadow under every building.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(x + TILE / 2, y + TILE - 6, 20, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (b.built < 1) {
    // Construction site: posts, planks and a progress bar.
    ctx.fillStyle = '#c9a86a';
    ctx.fillRect(x + 8, y + 8, TILE - 16, TILE - 16);
    ctx.strokeStyle = '#7a5c3e';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 8, y + 8, TILE - 16, TILE - 16);
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 8); ctx.lineTo(x + TILE - 8, y + TILE - 8);
    ctx.moveTo(x + TILE - 8, y + 8); ctx.lineTo(x + 8, y + TILE - 8);
    ctx.stroke();
    ctx.fillStyle = '#2e2a22';
    ctx.fillRect(x + 4, y - 8, TILE - 8, 6);
    ctx.fillStyle = '#7dc24a';
    ctx.fillRect(x + 4, y - 8, (TILE - 8) * b.built, 6);
    ctx.restore();
    return;
  }

  switch (b.type) {
    case 'storehouse': {
      ctx.fillStyle = '#8a6d4b';
      ctx.fillRect(x + 6, y + 16, TILE - 12, TILE - 22);
      ctx.fillStyle = '#6b4a2f';
      ctx.beginPath();
      ctx.moveTo(x + 2, y + 18);
      ctx.lineTo(x + TILE / 2, y + 2);
      ctx.lineTo(x + TILE - 2, y + 18);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3e2f1e';
      ctx.fillRect(x + TILE / 2 - 5, y + 28, 10, 12);
      ctx.fillStyle = '#d9a441';
      ctx.beginPath();
      ctx.arc(x + 12, y + 12, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'hut': {
      ctx.fillStyle = '#7a5c3e';
      ctx.fillRect(x + 8, y + 18, TILE - 16, TILE - 24);
      ctx.fillStyle = '#4c8f3f';
      ctx.beginPath();
      ctx.moveTo(x + 4, y + 20);
      ctx.lineTo(x + TILE / 2, y + 4);
      ctx.lineTo(x + TILE - 4, y + 20);
      ctx.closePath();
      ctx.fill();
      drawTree(ctx, x + TILE - 10, y + TILE - 10, 0.55);
      break;
    }
    case 'farm': {
      ctx.fillStyle = '#7a5c2e';
      ctx.fillRect(x + 4, y + 8, TILE - 8, TILE - 14);
      ctx.fillStyle = '#5d4a22';
      for (let r = 0; r < 3; r++) ctx.fillRect(x + 6, y + 12 + r * 11, TILE - 12, 3);
      const g = b.crop;
      const h = 4 + g * 12;
      ctx.fillStyle = g >= 1 ? '#d9a441' : '#7da05a';
      for (let i = 0; i < 4; i++) {
        const sx = x + 10 + i * 9;
        ctx.fillRect(sx, y + 34 - h, 3, h);
        ctx.beginPath();
        ctx.arc(sx + 1.5, y + 32 - h, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'mine': {
      ctx.fillStyle = '#6f6f78';
      ctx.beginPath();
      ctx.moveTo(x + 4, y + TILE - 6);
      ctx.lineTo(x + 10, y + 8);
      ctx.lineTo(x + TILE / 2, y + 2);
      ctx.lineTo(x + TILE - 8, y + 12);
      ctx.lineTo(x + TILE - 4, y + TILE - 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2e2a26';
      ctx.beginPath();
      ctx.arc(x + TILE / 2, y + 28, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c9a227';
      ctx.fillRect(x + TILE / 2 - 1, y + 22, 2, 12);
      break;
    }
    case 'house': {
      ctx.fillStyle = '#e8dcc8';
      ctx.fillRect(x + 8, y + 18, TILE - 16, TILE - 24);
      ctx.fillStyle = '#a8584a';
      ctx.beginPath();
      ctx.moveTo(x + 4, y + 20);
      ctx.lineTo(x + TILE / 2, y + 4);
      ctx.lineTo(x + TILE - 4, y + 20);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(x + TILE - 14, y + 8, 5, 12);
      ctx.fillStyle = '#f2c14e';
      ctx.fillRect(x + 12, y + 26, 8, 8);
      ctx.fillStyle = '#3e2f1e';
      ctx.fillRect(x + TILE / 2 - 4, y + 30, 8, 10);
      break;
    }
    case 'workshop': {
      ctx.fillStyle = '#5a6b8a';
      ctx.fillRect(x + 6, y + 16, TILE - 12, TILE - 22);
      ctx.fillStyle = '#3e4a63';
      ctx.beginPath();
      ctx.moveTo(x + 2, y + 18);
      ctx.lineTo(x + TILE / 2, y + 4);
      ctx.lineTo(x + TILE - 2, y + 18);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#d9b06a';
      ctx.fillRect(x + 10, y + 28, 12, 4);
      ctx.fillRect(x + 10, y + 34, 12, 4);
      ctx.fillStyle = '#8a6d3b';
      ctx.fillRect(x + TILE - 16, y + 26, 4, 12);
      break;
    }
    case 'storage': {
      ctx.fillStyle = '#b08a3e';
      ctx.fillRect(x + 8, y + 14, TILE - 16, TILE - 20);
      ctx.fillStyle = '#8a6d2e';
      ctx.fillRect(x + 8, y + 14, TILE - 16, 5);
      ctx.fillStyle = '#d9a441';
      ctx.beginPath();
      ctx.arc(x + TILE / 2, y + 26, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7da05a';
      ctx.beginPath();
      ctx.arc(x + TILE / 2 - 8, y + 30, 4, 0, Math.PI * 2);
      ctx.arc(x + TILE / 2 + 8, y + 30, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    default:
      ctx.fillStyle = def.color;
      ctx.fillRect(x + 6, y + 6, TILE - 12, TILE - 12);
  }
  ctx.restore();
}

function drawColonists(ctx, state) {
  for (const c of state.colonists) drawColonist(ctx, state, c);
}

function drawColonist(ctx, state, c) {
  const bobY = c.mode === 'walk' ? Math.abs(Math.sin(c.bob)) * -2 : 0;
  const x = c.x;
  const y = c.y + bobY;
  const selected = state.selectedId === c.id;

  if (selected) {
    ctx.strokeStyle = '#ffd54a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 8, 14, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(x, y + 9, 8, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body.
  ctx.fillStyle = c.color;
  ctx.beginPath();
  ctx.arc(x, y + 2, 8, 0, Math.PI * 2);
  ctx.fill();
  // Head.
  ctx.fillStyle = c.skin;
  ctx.beginPath();
  ctx.arc(x, y - 8, 6, 0, Math.PI * 2);
  ctx.fill();
  // Hair cap.
  ctx.fillStyle = '#3e2f1e';
  ctx.beginPath();
  ctx.arc(x, y - 10, 6, Math.PI, Math.PI * 2);
  ctx.fill();
  // Working swing: a tool that arcs as they chop, mine or hammer.
  if (c.mode === 'work' && c.swing > 0) {
    const a = -0.6 + (1 - c.swing) * 1.4;
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * 13, y - 4 + Math.sin(a) * 13);
    ctx.stroke();
  }
  // Carried goods ride over the head.
  if (c.carryRes) {
    const colors = { wood: '#8a6d3b', food: '#d94f6b', stone: '#8d8d96', planks: '#d9b06a' };
    ctx.fillStyle = colors[c.carryRes] || '#888';
    ctx.fillRect(x - 6, y - 24, 12, 6);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(c.carryAmt), x, y - 26);
  }
  // Name and current task.
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.strokeText(c.name, x, y - 30);
  ctx.fillStyle = '#2e2a22';
  ctx.fillText(c.name, x, y - 30);
  ctx.font = '10px sans-serif';
  ctx.lineWidth = 3;
  ctx.strokeText(c.task, x, y - 19);
  ctx.fillStyle = '#4a4030';
  ctx.fillText(c.task, x, y - 19);
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.ttl * 1.6);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
}

function drawFloats(ctx, state) {
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  for (const f of state.floats) {
    ctx.globalAlpha = Math.min(1, f.ttl);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawPlacement(ctx, state) {
  if (!state.placing || !state.hoverTile) return;
  const { tx, ty } = state.hoverTile;
  const ok = state.tiles[ty] && state.tiles[ty][tx]
    && state.tiles[ty][tx].type === 'grass' && !buildingAt(state, tx, ty);
  const x = tx * TILE;
  const y = ty * TILE;
  ctx.fillStyle = ok ? 'rgba(125,194,74,0.45)' : 'rgba(217,79,79,0.45)';
  ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
  ctx.strokeStyle = ok ? '#2e7d32' : '#b3261e';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4);
  const def = BUILDINGS[state.placing];
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.strokeText(def.name, x + TILE / 2, y - 6);
  ctx.fillStyle = '#2e2a22';
  ctx.fillText(def.name, x + TILE / 2, y - 6);
}

function drawNight(ctx, state) {
  const h = Math.floor(state.minutes / 60) % 24;
  const depth = h < 6 ? 0.28 : 0.22;
  ctx.fillStyle = `rgba(20,28,64,${depth})`;
  ctx.fillRect(0, 0, MAP_W, MAP_H);
  // Lamplight around finished houses and the storehouse.
  for (const b of state.buildings) {
    if (b.built < 1 || (b.type !== 'house' && b.type !== 'storehouse')) continue;
    const p = buildingCenter(b);
    const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 46);
    g.addColorStop(0, 'rgba(255,214,120,0.5)');
    g.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = g;
    ctx.fillRect(p.x - 46, p.y - 46, 92, 92);
  }
}
