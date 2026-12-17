/**
 * Shared Campus Game State & Unified Dynamic Interact Prompt Manager
 * - Auto-persists stars, landmark stamps, unlocked accessories & high scores to localStorage
 * - Manages the top-bar ⭐ star counter & bottom-right dynamic interact button
 * - Zero heavy assets; Web Audio SFX wrapped safely in try...catch
 */

const STORAGE_KEY = 'wkf_campus_game_state_v1';

const DEFAULT_STATE = {
  stars: 0,
  stamps: [],
  passportStamps: [],
  unlockedAccessories: [],
  equippedAccessories: [],
  highScores: {},
  talkedRoles: [],
  talkedNpcIds: [],
  friendlyAngelAwarded: false,
  discoveredProps: [],
};

let _sharedAudioCtx = null;
function getAudioCtx() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!_sharedAudioCtx) _sharedAudioCtx = new AudioCtx();
    if (_sharedAudioCtx.state === 'suspended') _sharedAudioCtx.resume().catch(() => {});
    return _sharedAudioCtx;
  } catch {
    return null;
  }
}

export function playSoftChime(freqA = 880, freqB = 1318.5, duration = 0.28) {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [freqA, freqB].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + duration + 0.02);
    });
  } catch {
    // Ignore audio policy restrictions on mobile
  }
}

export class CampusGameState {
  constructor() {
    this.state = this._load();
    this.listeners = new Set();

    // DOM bindings
    this.starValEl = document.getElementById('star-count-value');
    this.starPillEl = document.getElementById('star-counter-pill');
    this.interactBtnEl = document.getElementById('interact-main-btn');
    this.interactLabelEl = document.getElementById('interact-main-label');

    this._activeInteract = null;
    this._bindInteractButton();
    this._syncStarUI(false);
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return {
          ...DEFAULT_STATE,
          stamps: [],
          passportStamps: [],
          unlockedAccessories: [],
          equippedAccessories: [],
          highScores: {},
          talkedRoles: [],
          talkedNpcIds: [],
          friendlyAngelAwarded: false,
          discoveredProps: [],
        };
      }
      const parsed = JSON.parse(raw);
      return {
        stars: Number(parsed.stars) || 0,
        stamps: Array.isArray(parsed.stamps) ? parsed.stamps : [],
        passportStamps: Array.isArray(parsed.passportStamps) ? parsed.passportStamps : [],
        unlockedAccessories: Array.isArray(parsed.unlockedAccessories) ? parsed.unlockedAccessories : [],
        equippedAccessories: Array.isArray(parsed.equippedAccessories) ? parsed.equippedAccessories : [],
        highScores: parsed.highScores && typeof parsed.highScores === 'object' ? parsed.highScores : {},
        talkedRoles: Array.isArray(parsed.talkedRoles) ? parsed.talkedRoles : [],
        talkedNpcIds: Array.isArray(parsed.talkedNpcIds) ? parsed.talkedNpcIds : [],
        friendlyAngelAwarded: !!parsed.friendlyAngelAwarded,
        discoveredProps: Array.isArray(parsed.discoveredProps) ? parsed.discoveredProps : [],
      };
    } catch {
      return {
        ...DEFAULT_STATE,
        stamps: [],
        passportStamps: [],
        unlockedAccessories: [],
        equippedAccessories: [],
        highScores: {},
        talkedRoles: [],
        talkedNpcIds: [],
        friendlyAngelAwarded: false,
        discoveredProps: [],
      };
    }
  }

  _save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore private browsing quota errors
    }
  }

  _emit() {
    for (const fn of this.listeners) {
      try {
        fn(this.state);
      } catch {
        // ignore listener errors
      }
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  getState() {
    return this.state;
  }

  addStars(amount = 1) {
    if (!amount || amount <= 0) return;
    this.state.stars += amount;
    this._save();
    this._syncStarUI(true);
    playSoftChime(880, 1318.5, 0.25);
    this._emit();
  }

  collectStamp(stampId) {
    if (!stampId || this.state.stamps.includes(stampId)) return false;
    this.state.stamps.push(stampId);
    this.state.stars += 1;
    this._save();
    this._syncStarUI(true);
    playSoftChime(784, 1174.6, 0.3);
    this._emit();
    return true;
  }

  collectPassportStamp(landmarkId, rewardStars = 10) {
    if (!landmarkId || this.state.passportStamps.includes(landmarkId)) return false;
    this.state.passportStamps.push(landmarkId);
    this.state.stars += rewardStars;
    this._save();
    this._syncStarUI(true);
    playSoftChime(784, 1318.5, 0.34);
    this._emit();
    return true;
  }

  spendStars(amount) {
    if (!amount || amount <= 0 || this.state.stars < amount) return false;
    this.state.stars -= amount;
    this._save();
    this._syncStarUI(true);
    this._emit();
    return true;
  }

  toggleEquipAccessory(accId) {
    if (!accId || !this.state.unlockedAccessories.includes(accId)) return false;
    const idx = this.state.equippedAccessories.indexOf(accId);
    if (idx >= 0) {
      this.state.equippedAccessories.splice(idx, 1);
    } else {
      this.state.equippedAccessories.push(accId);
    }
    this._save();
    this._emit();
    return true;
  }

  recordDialogue(npcId, roleType) {
    let changed = false;
    if (npcId !== undefined && !this.state.talkedNpcIds.includes(npcId)) {
      this.state.talkedNpcIds.push(npcId);
      changed = true;
    }
    if (roleType && !this.state.talkedRoles.includes(roleType)) {
      this.state.talkedRoles.push(roleType);
      changed = true;
    }
    let newlyUnlockedAngel = false;
    if (
      !this.state.friendlyAngelAwarded &&
      this.state.talkedRoles.includes('principal') &&
      this.state.talkedRoles.includes('teacher') &&
      this.state.talkedRoles.includes('student')
    ) {
      this.state.friendlyAngelAwarded = true;
      this.state.stars += 10;
      newlyUnlockedAngel = true;
      changed = true;
      this._syncStarUI(true);
      playSoftChime(659.25, 1318.5, 0.36);
    }
    if (changed) {
      this._save();
      this._emit();
    }
    return { newlyUnlockedAngel, friendsCount: this.state.talkedNpcIds.length };
  }

  discoverProp(propTypeId, rewardStars = 2) {
    if (!propTypeId || this.state.discoveredProps.includes(propTypeId)) return false;
    this.state.discoveredProps.push(propTypeId);
    this.state.stars += rewardStars;
    this._save();
    this._syncStarUI(true);
    playSoftChime(880, 1318.5, 0.25);
    this._emit();
    return true;
  }

  unlockAccessory(accId) {
    if (!accId || this.state.unlockedAccessories.includes(accId)) return false;
    this.state.unlockedAccessories.push(accId);
    this._save();
    this._emit();
    return true;
  }

  setHighScore(gameId, score) {
    if (!gameId) return false;
    const prev = this.state.highScores[gameId] || 0;
    if (score > prev) {
      this.state.highScores[gameId] = score;
      this._save();
      this._emit();
      return true;
    }
    return false;
  }

  _syncStarUI(animate) {
    if (this.starValEl) {
      this.starValEl.textContent = String(this.state.stars);
    }
    if (animate && this.starPillEl) {
      this.starPillEl.classList.remove('star-pop');
      // Force reflow for restart
      void this.starPillEl.offsetWidth;
      this.starPillEl.classList.add('star-pop');
    }
  }

  _bindInteractButton() {
    if (this.interactBtnEl) {
      // Prevent touch/click from bleeding into 3D canvas raycaster
      this.interactBtnEl.addEventListener('pointerdown', (e) => e.stopPropagation());
      this.interactBtnEl.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this._activeInteract && typeof this._activeInteract.onInteract === 'function') {
          this._activeInteract.onInteract();
        }
      });
    }

    // Keyboard shortcut 'E' to trigger nearby interact button
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyE' && !e.repeat) {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
        if (this._activeInteract && typeof this._activeInteract.onInteract === 'function') {
          this._activeInteract.onInteract();
        }
      }
    });
  }

  /**
   * Update the dynamic bottom-right primary interact button with the nearest interactable candidate.
   * @param {null | { id: string, label: string, onInteract: Function }} candidate
   */
  setActiveInteract(candidate) {
    this._activeInteract = candidate || null;
    if (!this.interactBtnEl || !this.interactLabelEl) return;

    if (candidate) {
      if (this.interactLabelEl.textContent !== candidate.label) {
        this.interactLabelEl.textContent = candidate.label;
      }
      this.interactBtnEl.classList.remove('hidden');
    } else {
      this.interactBtnEl.classList.add('hidden');
    }
  }
}
