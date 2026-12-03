// state.js — the colony's whole state: time, seasons, resources, tiles,
// buildings, colonists, and the event log. One object, created fresh per game.

export const TILE = 48;
export const COLS = 20;
export const ROWS = 12;
export const MAP_W = COLS * TILE;
export const MAP_H = ROWS * TILE;

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const SEASON_DAYS = 7;
export const DAY_SECONDS = 75; // one full game day at 1x speed
export const WIN_DAY = 30;
export const WIN_POP = 10;

export const FIRST_NAMES = [
  'Mira', 'Tomas', 'Wren', 'Kessa', 'Odo', 'Pell', 'Sable', 'Jory',
  'Brin', 'Ansel', 'Faye', 'Corin', 'Nell', 'Hodge', 'Tamsin', 'Rurik',
  'Ida', 'Bram', 'Lark', 'Silas', 'Noor', 'Emmet', 'Cleo', 'Dunstan',
];
export const LAST_NAMES = [
  'Solen', 'Brindle', 'Alder', 'Marlowe', 'Fenwick', 'Rook', 'Quinn', 'Hale',
  'Thistledown', 'Ashford', 'Wrenfield', 'Kettle', 'Barrow', 'Fenn', 'Lockwood', 'Pike',
];

/** Deterministic seeded RNG (mulberry32) so demo states are reproducible. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seasonOf(day) {
  return SEASONS[Math.floor((day - 1) / SEASON_DAYS) % 4];
}

export function seasonEffect(season) {
  // How each season changes the settlement: farms stall in winter, trees
  // regrow fast in spring, berries are scarce in winter.
  if (season === 'Winter') return { farmGrowth: 0, treeRegrow: 0.4, berryYield: 0, label: 'Farms sleep under frost. Berries are gone.' };
  if (season === 'Spring') return { farmGrowth: 1.3, treeRegrow: 1.6, berryYield: 1, label: 'Spring rain: crops and saplings grow fast.' };
  if (season === 'Summer') return { farmGrowth: 1.2, treeRegrow: 1.0, berryYield: 1.5, label: 'Long warm days: berries are plentiful.' };
  return { farmGrowth: 0.9, treeRegrow: 0.8, berryYield: 1, label: 'Autumn harvest: steady work before the cold.' };
}

export function createGameState(seed) {
  const rng = makeRng(seed);
  const state = {
    seed,
    rng,
    day: 1,
    minutes: 360, // 06:00 on day one
    speed: 1,
    paused: false,
    muted: false,
    over: null, // 'win' | 'lose' | null
    resources: { wood: 24, food: 30, stone: 12, planks: 0 },
    caps: { pop: 4, storage: 200 },
    tiles: [],
    buildings: [],
    colonists: [],
    nextColonistId: 1,
    nextBuildingId: 1,
    selectedId: null,
    placing: null, // building type id being placed, or null
    hoverTile: null,
    particles: [],
    floats: [],
    log: [],
    stats: { chopped: 0, harvested: 0, mined: 0, built: 0, left: 0, arrived: 0 },
    immigrantIn: 3, // days until the next newcomer may arrive
    mealDoneToday: { breakfast: false, supper: false },
    nightRestDone: false,
    time: 0, // total seconds played
    message: null,
    messageUntil: 0,
  };
  return state;
}

export function addLog(state, text) {
  state.log.unshift({ day: state.day, text });
  if (state.log.length > 40) state.log.length = 40;
}

export function showMessage(state, text, seconds = 4) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}

/** Advance the clock; returns how many whole days passed. */
export function advanceTime(state, dtSeconds) {
  const prevDay = state.day;
  const dayFrac = (dtSeconds * state.speed) / DAY_SECONDS;
  state.minutes += dayFrac * 1440;
  state.time += dtSeconds * state.speed;
  while (state.minutes >= 1440) {
    state.minutes -= 1440;
    state.day += 1;
    state.mealDoneToday = { breakfast: false, supper: false };
    state.nightRestDone = false;
  }
  return state.day - prevDay;
}

export function clockText(state) {
  const h = Math.floor(state.minutes / 60) % 24;
  const m = Math.floor(state.minutes % 60);
  const hh = String(h).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  const part = h < 6 || h >= 21 ? 'Night' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening';
  return `${hh}:${mm} ${part}`;
}

export function isNight(state) {
  const h = Math.floor(state.minutes / 60) % 24;
  return h < 6 || h >= 21;
}

export function housingCapacity(state) {
  let cap = 4; // the storehouse shelters four
  for (const b of state.buildings) {
    if (b.type === 'house' && b.built >= 1) cap += 2;
  }
  return cap;
}

export function storageCapacity(state) {
  let cap = 200;
  for (const b of state.buildings) {
    if (b.type === 'storage' && b.built >= 1) cap += 150;
  }
  return cap;
}

export function addResource(state, res, amount) {
  const cap = storageCapacity(state);
  const cur = state.resources[res];
  const next = Math.max(0, Math.min(cap, cur + amount));
  const gained = next - cur;
  state.resources[res] = next;
  return gained;
}

export function spendResource(state, res, amount) {
  if (state.resources[res] < amount) return false;
  state.resources[res] -= amount;
  return true;
}

export function canAfford(state, cost) {
  return Object.entries(cost).every(([res, amt]) => state.resources[res] >= amt);
}

export function payCost(state, cost) {
  if (!canAfford(state, cost)) return false;
  for (const [res, amt] of Object.entries(cost)) state.resources[res] -= amt;
  return true;
}

export function totalStored(state) {
  return Object.values(state.resources).reduce((a, b) => a + b, 0);
}

export function averageMorale(state) {
  if (!state.colonists.length) return 0;
  return Math.round(state.colonists.reduce((a, c) => a + c.morale, 0) / state.colonists.length);
}

export function checkWinLose(state) {
  if (state.over) return;
  if (state.colonists.length === 0) {
    state.over = 'lose';
    addLog(state, 'The last colonist walked away. Hearthwick stands empty.');
    return;
  }
  if (state.day >= WIN_DAY && state.colonists.length >= WIN_POP) {
    state.over = 'win';
    addLog(state, `Day ${WIN_DAY} reached with ${state.colonists.length} colonists — Hearthwick thrives!`);
  }
}
