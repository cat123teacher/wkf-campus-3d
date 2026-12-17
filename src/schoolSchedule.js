import * as THREE from 'three';
import { isMobileDevice } from './scene.js';

/**
 * Living Campus Schedule Clock, Hong Kong Daylight Moods & Web Audio 4-Note School Bell
 */

export const SCHEDULE_PERIODS = [
  {
    id: 'MORNING',
    time: '07:50',
    label: '早上上學',
    shortLabel: '上學',
    icon: '🌅',
    playBell: false,
    sunColor: 0xffd59e,
    sunIntensity: 2.15,
    sunElevationDeg: 22,
    sunAzimuthDeg: 105,
    exposure: 0.90,
  },
  {
    id: 'ASSEMBLY',
    time: '08:05',
    label: '升旗禮',
    shortLabel: '升旗',
    icon: '🚩',
    playBell: true,
    sunColor: 0xffe6bd,
    sunIntensity: 2.3,
    sunElevationDeg: 28,
    sunAzimuthDeg: 115,
    exposure: 0.92,
  },
  {
    id: 'CLASS',
    time: '08:30',
    label: '上課時間',
    shortLabel: '上課',
    icon: '📚',
    playBell: true,
    sunColor: 0xfff5e4,
    sunIntensity: 2.45,
    sunElevationDeg: 44,
    sunAzimuthDeg: 132,
    exposure: 0.93,
  },
  {
    id: 'RECESS',
    time: '10:15',
    label: '小息時間',
    shortLabel: '小息',
    icon: '🔔',
    playBell: true,
    sunColor: 0xfff6e8,
    sunIntensity: 2.55,
    sunElevationDeg: 52,
    sunAzimuthDeg: 145,
    exposure: 0.94,
  },
  {
    id: 'DISMISSAL',
    time: '15:15',
    label: '放學時間',
    shortLabel: '放學',
    icon: '🌇',
    playBell: true,
    sunColor: 0xffc88a,
    sunIntensity: 2.2,
    sunElevationDeg: 20,
    sunAzimuthDeg: 235,
    exposure: 0.89,
  },
];

export class SchoolScheduleManager {
  constructor({ sunLight, renderer, onPeriodChange }) {
    this.sunLight = sunLight;
    this.renderer = renderer;
    this.onPeriodChange = onPeriodChange;

    this.periodIndex = 3; // Start in lively RECESS (10:15 小息時間) so campus feels immediately alive!
    this.periodDuration = 90; // 90 seconds per period
    this.timer = 0;
    this.autoAdvance = true;
    this.muted = false;
    this._audioCtx = null;
    this._userInteracted = false;

    // Unlock Web Audio ONLY after a real user tap/click (prevents mobile autoplay/mute errors)
    const unlockAudio = () => {
      this._userInteracted = true;
      try {
        if (this._audioCtx && this._audioCtx.state === 'suspended') {
          this._audioCtx.resume().catch(() => {});
        }
      } catch {
        // ignore
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });

    // Smooth lighting interpolation targets
    this._targetSunColor = new THREE.Color();
    this._targetSunPos = new THREE.Vector3();
    this._targetIntensity = 2.45;
    this._targetExposure = 0.92;

    this._bindUI();
    this.setPeriod(SCHEDULE_PERIODS[this.periodIndex].id, false);
  }

  get currentPeriod() {
    return SCHEDULE_PERIODS[this.periodIndex];
  }

  _bindUI() {
    this.clockTextEl = document.getElementById('schedule-clock-text');
    this.pauseBtn = document.getElementById('btn-schedule-pause');
    this.muteBtn = document.getElementById('btn-schedule-mute');
    this.periodBtns = Array.from(document.querySelectorAll('[data-period]'));

    for (const btn of this.periodBtns) {
      btn.addEventListener('click', () => {
        this.setPeriod(btn.dataset.period, true);
      });
    }

    if (this.pauseBtn) {
      this.pauseBtn.addEventListener('click', () => {
        this.autoAdvance = !this.autoAdvance;
        this.pauseBtn.textContent = this.autoAdvance ? '⏸' : '▶';
        this.pauseBtn.title = this.autoAdvance ? '暫停自動流逝' : '恢復自動流逝';
      });
    }

    if (this.muteBtn) {
      this.muteBtn.addEventListener('click', () => {
        this.muted = !this.muted;
        this.muteBtn.textContent = this.muted ? '🔇' : '🔊';
        this.muteBtn.title = this.muted ? '開啟校園鐘聲' : '靜音校園鐘聲';
      });
    }
  }

  setPeriod(periodId, triggerBell = true) {
    const idx = SCHEDULE_PERIODS.findIndex((p) => p.id === periodId);
    if (idx === -1) return;
    this.periodIndex = idx;
    this.timer = 0;

    const p = SCHEDULE_PERIODS[idx];
    if (this.clockTextEl) {
      this.clockTextEl.textContent = `${p.icon} ${p.time} ${p.label}`;
    }
    const twTimeEl = document.getElementById('tw-pill-time');
    if (twTimeEl) {
      twTimeEl.textContent = `${p.icon} ${p.time} ${p.shortLabel}`;
    }
    for (const btn of this.periodBtns) {
      btn.classList.toggle('active', btn.dataset.period === p.id);
    }

    // Compute target sun lighting for smooth transition (brighter exposure on mobile/iPad without PMREM IBL)
    const mobileBoost = isMobileDevice() ? 0.14 : 0;
    this._targetSunColor.setHex(p.sunColor);
    this._targetIntensity = p.sunIntensity + (isMobileDevice() ? 0.25 : 0);
    this._targetExposure = p.exposure + mobileBoost;
    const phi = THREE.MathUtils.degToRad(90 - p.sunElevationDeg);
    const theta = THREE.MathUtils.degToRad(p.sunAzimuthDeg);
    this._targetSunPos.setFromSphericalCoords(125, phi, theta);

    if (triggerBell && p.playBell && !this.muted) {
      this.playSchoolBell(p.id);
    }

    if (this.onPeriodChange) {
      this.onPeriodChange(p.id, p);
    }
  }

  /**
   * Synthesize a crisp, gentle 4-note Hong Kong school chime via Web Audio API
   * (zero external audio files, never throws even if browser blocks autoplay before click).
   */
  playSchoolBell(periodId) {
    if (!this._userInteracted) return; // Never initialize AudioContext before user gesture on mobile
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this._audioCtx) this._audioCtx = new AudioCtx();
      if (this._audioCtx.state === 'suspended') {
        this._audioCtx.resume().catch(() => {});
      }

      const now = this._audioCtx.currentTime;
      // Classic gentle 4-note chime: E5 -> C5 -> D5 -> G4 (or ascending for recess/dismissal)
      const notes =
        periodId === 'CLASS'
          ? [659.25, 523.25, 587.33, 392.0]
          : [523.25, 659.25, 783.99, 1046.5];

      notes.forEach((freq, i) => {
        const start = now + i * 0.42;
        const osc = this._audioCtx.createOscillator();
        const overtone = this._audioCtx.createOscillator();
        const gain = this._audioCtx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(freq * 2, start);

        const overGain = this._audioCtx.createGain();
        overGain.gain.setValueAtTime(0.08, start);
        overGain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.14, start + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.85);

        osc.connect(gain);
        overtone.connect(overGain);
        overGain.connect(gain);
        gain.connect(this._audioCtx.destination);

        osc.start(start);
        overtone.start(start);
        osc.stop(start + 0.9);
        overtone.stop(start + 0.9);
      });
    } catch {
      // Quietly ignore if audio context is unavailable
    }
  }

  update(dt) {
    // Auto-cycle schedule every 90 seconds (ASSEMBLY manages its own ~55s completion -> CLASS)
    if (this.autoAdvance && this.currentPeriod.id !== 'ASSEMBLY') {
      this.timer += dt;
      if (this.timer >= this.periodDuration) {
        const nextIdx = (this.periodIndex + 1) % SCHEDULE_PERIODS.length;
        this.setPeriod(SCHEDULE_PERIODS[nextIdx].id, true);
      }
    }

    // Smoothly blend sunlight direction, color & exposure
    const lerpFactor = Math.min(1, dt * 1.8);
    if (this.sunLight) {
      this.sunLight.color.lerp(this._targetSunColor, lerpFactor);
      this.sunLight.intensity = THREE.MathUtils.lerp(
        this.sunLight.intensity,
        this._targetIntensity,
        lerpFactor
      );
      this.sunLight.position.lerp(this._targetSunPos, lerpFactor);
    }
    if (this.renderer) {
      this.renderer.toneMappingExposure = THREE.MathUtils.lerp(
        this.renderer.toneMappingExposure,
        this._targetExposure,
        lerpFactor
      );
    }
  }
}
