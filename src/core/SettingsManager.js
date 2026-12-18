// Degrees per mouse count at sensitivity 1.0 for each supported game
export const GAME_YAW = {
  cs2: 0.022,
  valorant: 0.07,
  apex: 0.022,
  overwatch: 0.0066
};

// Default Player Configuration
export const DEFAULT_SETTINGS = {
  // Mouse & Sensitivity
  dpi: 800,
  gameSource: 'cs2', // 'cs2' (Source engine = m_yaw 0.022), 'valorant' (yaw 0.07), 'overwatch', 'apex'
  inGameSens: 1.25,
  scopedSensMultiplier: 1.0,
  invertY: false,
  rawInput: true,

  // Camera & FOV
  fov: 103, // 103 Overwatch/Valorant standard, CS 90 Hor+ = ~106

  // Crosshair
  crosshair: {
    style: 'cross', // cross, dot, circle, plus_dot, cs_classic
    color: '#00ff66',
    size: 10,
    thickness: 2,
    gap: 4,
    dot: true,
    dotSize: 3,
    outline: true,
    outlineColor: '#000000',
    outlineThickness: 1,
    opacity: 1.0
  },

  // Audio
  masterVolume: 70,
  sfxVolume: 80,
  hitSound: 'bell', // bell, ding, metallic, pop

  // Visuals & Graphics
  bulletTracers: true,
  bulletHoles: true,
  targetColor: '', // empty = each drill's own color
  bests: {}, // personal best score per drill id
  targetSizeMult: 1.0,
  graphicsQuality: 'high', // 'ultra', 'high', 'medium', 'low', 'potato'
  resolutionScale: 1.0,   // 0.67, 0.75, 1.0, 1.25
  particleDensity: 'full', // 'full', 'reduced', 'off'
  maxFps: 'unlimited',     // 'unlimited', '240', '144', '120', '60', '30'
  showFps: true,
  maxDecals: 35,
  infiniteAmmo: false
};

export class SettingsManager {
  constructor() {
    this.storageKey = 'aimlabs_advanced_settings_v1';
    this.settings = this.loadSettings();
  }

  loadSettings() {
    try {
      const saved = localStorage.getItem(this.storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        return { ...DEFAULT_SETTINGS, ...parsed, crosshair: { ...DEFAULT_SETTINGS.crosshair, ...parsed.crosshair } };
      }
    } catch (e) {
      console.warn('Could not load settings from localStorage', e);
    }
    return { ...DEFAULT_SETTINGS };
  }

  saveSettings() {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.settings));
    } catch (e) {
      console.warn('Could not save settings to localStorage', e);
    }
  }

  get(key) {
    return this.settings[key];
  }

  set(key, value) {
    this.settings[key] = value;
    this.saveSettings();
  }

  // Degrees of camera rotation per mouse count at sensitivity 1.0
  // (single source of truth for both the camera and the converter UI).
  getRadiansPerCount(isAds = false) {
    const yawDeg = GAME_YAW[this.settings.gameSource] || GAME_YAW.cs2;
    let sens = Number(this.settings.inGameSens) || 1;
    if (isAds) sens *= this.settings.scopedSensMultiplier;
    return sens * yawDeg * (Math.PI / 180);
  }

  convertSens(fromGame, toGame, sensValue) {
    return (sensValue * GAME_YAW[fromGame] / GAME_YAW[toGame]).toFixed(3);
  }

  // cm / 360 calculation
  calculateCmPer360() {
    const radPerCount = this.getRadiansPerCount();
    const countsPer360 = (2 * Math.PI) / radPerCount;
    const inchesPer360 = countsPer360 / this.settings.dpi;
    const cmPer360 = inchesPer360 * 2.54;
    return cmPer360.toFixed(1);
  }
}

export const settingsManager = new SettingsManager();
