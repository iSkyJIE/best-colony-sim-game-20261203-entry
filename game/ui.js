// ui.js — the DOM around the canvas: the resource bar, the day and season
// readout, the build menu that opens over the map, the colonist panel and
// the settlement log. All of it plain DOM so it stays crisp in screenshots.

import { BUILDINGS, BUILD_ORDER, costText } from './buildings.js';
import {
  averageMorale, canAfford, clockText, housingCapacity, seasonEffect,
  seasonOf, storageCapacity,
} from './state.js';
import { JOB_LABELS, setJob } from './colonists.js';

const RES_ICONS = { wood: '🪵', food: '🍎', stone: '🪨', planks: '🧱' };
const RES_NAMES = { wood: 'Wood', food: 'Food', stone: 'Stone', planks: 'Planks' };

export function buildUi(state, hooks) {
  const $ = (id) => document.getElementById(id);

  // Build menu cards.
  const menu = $('build-menu');
  for (const key of BUILD_ORDER) {
    const def = BUILDINGS[key];
    const card = document.createElement('button');
    card.className = 'build-card';
    card.dataset.type = key;
    card.innerHTML = `
      <span class="build-card-name">${def.name}</span>
      <span class="build-card-cost">${costText(def.cost)}</span>
      <span class="build-card-desc">${def.desc}</span>`;
    card.addEventListener('click', () => hooks.onPickBuilding(key));
    menu.appendChild(card);
  }

  // Top bar buttons.
  $('btn-build').addEventListener('click', () => hooks.onToggleBuild());
  $('btn-pause').addEventListener('click', () => hooks.onTogglePause());
  $('btn-sound').addEventListener('click', () => hooks.onToggleSound());
  for (const s of [1, 2, 3]) {
    $(`btn-speed-${s}`).addEventListener('click', () => hooks.onSetSpeed(s));
  }
  $('btn-help').addEventListener('click', () => {
    $('help-panel').classList.toggle('hidden');
  });
  $('btn-close-help').addEventListener('click', () => $('help-panel').classList.add('hidden'));

  // Colonist job buttons.
  for (const job of Object.keys(JOB_LABELS)) {
    const btn = document.createElement('button');
    btn.className = 'job-btn';
    btn.dataset.job = job;
    btn.textContent = JOB_LABELS[job];
    btn.addEventListener('click', () => hooks.onSetJob(job));
    $('job-buttons').appendChild(btn);
  }
}

export function refreshHud(state) {
  const $ = (id) => document.getElementById(id);
  for (const res of ['wood', 'food', 'stone', 'planks']) {
    $(`res-${res}`).textContent = `${RES_ICONS[res]} ${RES_NAMES[res]} ${Math.floor(state.resources[res])}`;
    const cap = storageCapacity(state);
    $(`res-${res}`).classList.toggle('low', res === 'food' && state.resources.food < 10);
    $(`res-${res}`).title = `Stored ${Math.floor(state.resources[res])} of ${cap}`;
  }
  $('res-pop').textContent = `👥 ${state.colonists.length}/${housingCapacity(state)}`;
  $('day-readout').textContent = `Day ${state.day} · ${seasonOf(state.day)}`;
  $('clock-readout').textContent = clockText(state);
  $('season-note').textContent = seasonEffect(seasonOf(state.day)).label;

  $('btn-pause').textContent = state.paused ? '▶ Resume' : '⏸ Pause';
  $('btn-pause').classList.toggle('active', state.paused);
  for (const s of [1, 2, 3]) {
    $(`btn-speed-${s}`).classList.toggle('active', !state.paused && state.speed === s);
  }
  $('btn-sound').textContent = state.muted ? '🔇 Muted' : '🔊 Sound';
  $('btn-build').classList.toggle('active', !!state.placing);

  // Build cards: grey out what the colony cannot afford.
  for (const card of document.querySelectorAll('.build-card')) {
    const def = BUILDINGS[card.dataset.type];
    card.classList.toggle('cant-afford', !canAfford(state, def.cost));
    card.classList.toggle('placing', state.placing === card.dataset.type);
  }

  // Objective line.
  const obj = $('objective');
  if (state.over === 'win') obj.textContent = '🏆 Hearthwick thrives! You win.';
  else if (state.over === 'lose') obj.textContent = '💔 The colony is gone. Try again?';
  else obj.textContent = `Goal: reach Day 30 with ${Math.max(0, 10 - state.colonists.length)} more colonist${10 - state.colonists.length === 1 ? '' : 's'} — Day ${state.day}/30`;

  // Bottom status strip.
  $('status-morale').textContent = `${averageMorale(state)}%`;
  $('status-food').textContent = state.resources.food < 10 ? '⚠ Low!' : `${Math.floor(state.resources.food)}`;
  $('status-next').textContent = state.colonists.length >= housingCapacity(state)
    ? 'Build cottages to welcome newcomers'
    : `Next newcomer in ~${Math.max(1, Math.ceil(state.immigrantIn))} day${Math.ceil(state.immigrantIn) === 1 ? '' : 's'}`;

  // Selected colonist panel.
  const sel = state.colonists.find((c) => c.id === state.selectedId) || null;
  $('colonist-panel').classList.toggle('hidden', !sel);
  if (sel) {
    $('colonist-name').textContent = `${sel.name} — ${JOB_LABELS[sel.job]}`;
    $('colonist-task').textContent = `Doing: ${sel.task}`;
    $('colonist-hunger').textContent = `Hunger ${Math.round(sel.hunger)}`;
    $('colonist-energy').textContent = `Energy ${Math.round(sel.energy)}`;
    $('colonist-morale').textContent = `Morale ${Math.round(sel.morale)}`;
    setBar('bar-hunger', sel.hunger);
    setBar('bar-energy', sel.energy);
    setBar('bar-morale', sel.morale);
    for (const btn of document.querySelectorAll('.job-btn')) {
      btn.classList.toggle('active', btn.dataset.job === sel.job);
    }
  }

  // Message toast.
  const toast = $('toast');
  if (state.message && state.time < state.messageUntil) {
    toast.textContent = state.message;
    toast.classList.remove('hidden');
  } else {
    toast.classList.add('hidden');
  }

  // End overlay.
  const end = $('end-overlay');
  if (state.over) {
    end.classList.remove('hidden');
    $('end-title').textContent = state.over === 'win' ? '🏆 Hearthwick Thrives!' : '💔 Hearthwick Falls Silent';
    $('end-text').textContent = state.over === 'win'
      ? `Thirty days, ${state.colonists.length} colonists, and a settlement that will outlast the winter. You built a home.`
      : 'Every colonist has gone. The storehouse stands empty, and the chimneys are cold.';
  } else {
    end.classList.add('hidden');
  }
}

function setBar(id, value) {
  const el = document.getElementById(id);
  el.style.width = `${Math.max(0, Math.min(100, value))}%`;
  el.classList.toggle('low', value < 30);
}

export function refreshLog(state) {
  const el = document.getElementById('log-list');
  const html = state.log.slice(0, 9).map((e) => `<li><b>Day ${e.day}</b> — ${escapeHtml(e.text)}</li>`).join('');
  if (el.dataset.rendered !== html) {
    el.innerHTML = html;
    el.dataset.rendered = html;
  }
}

function escapeHtml(s) {
  return s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
}

export function showBuildMenu(show) {
  document.getElementById('build-menu').classList.toggle('open', show);
  document.getElementById('build-hint').classList.toggle('hidden', !show);
}
