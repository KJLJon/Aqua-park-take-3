// localStorage persistence for settings, best times, unlocks

const STORAGE_KEY = 'aquaslide_';

const DEFAULTS = {
  settings: {
    graphicsQuality: 'medium',   // 'low', 'medium', 'high'
    maxPixelRatio: 1.5,
    shadows: false,
    postprocessing: false,
    vfxTrails: true,
    vfxSplash: true,
    sensitivity: 1.0,
    leftHanded: false,
    musicEnabled: true,
    sfxEnabled: true,
    practiceMode: false,
  },
  bestTimes: {},        // { trackId: timeMs }
  bestPlacement: {},    // { trackId: placement }
  selectedPalette: 0,
  selectedAccessory: 0,
  unlocks: [],          // ['accessory_goggles', 'palette_3', ...]
};

function load(key) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY + key);
    if (raw === null) return DEFAULTS[key] !== undefined ? structuredClone(DEFAULTS[key]) : null;
    return JSON.parse(raw);
  } catch {
    return DEFAULTS[key] !== undefined ? structuredClone(DEFAULTS[key]) : null;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(STORAGE_KEY + key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable — silent fail
  }
}

export function getSettings() {
  const saved = load('settings');
  return { ...DEFAULTS.settings, ...saved };
}

export function saveSettings(settings) {
  save('settings', settings);
}

export function getBestTime(trackId = 'default') {
  const times = load('bestTimes') || {};
  return times[trackId] || null;
}

export function saveBestTime(trackId, timeMs) {
  const times = load('bestTimes') || {};
  if (!times[trackId] || timeMs < times[trackId]) {
    times[trackId] = timeMs;
    save('bestTimes', times);
    return true; // new best
  }
  return false;
}

export function getBestPlacement(trackId = 'default') {
  const p = load('bestPlacement') || {};
  return p[trackId] || null;
}

export function saveBestPlacement(trackId, placement) {
  const p = load('bestPlacement') || {};
  if (!p[trackId] || placement < p[trackId]) {
    p[trackId] = placement;
    save('bestPlacement', p);
    return true;
  }
  return false;
}

export function getCosmetics() {
  return {
    palette: load('selectedPalette') ?? 0,
    accessory: load('selectedAccessory') ?? 0,
  };
}

export function saveCosmetics(palette, accessory) {
  save('selectedPalette', palette);
  save('selectedAccessory', accessory);
}

export function getUnlocks() {
  return load('unlocks') || [];
}

export function addUnlock(id) {
  const unlocks = getUnlocks();
  if (!unlocks.includes(id)) {
    unlocks.push(id);
    save('unlocks', unlocks);
  }
}
