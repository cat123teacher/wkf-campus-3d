import * as THREE from 'three';
import { isMobileDevice } from './scene.js';

/**
 * Phase 4: One-Click Dynamic Weather System (☀️ Sunny / 🌅 Sunset / 🌧️ Light Rain)
 * - Smoothly interpolates sky, fog & directional sunlight
 * - Ultra-lightweight single-draw-call THREE.LineSegments rain box following camera
 *   (strictly capped at 350 streaks on mobile, 850 on desktop)
 * - Notifies npcManager.setWeather(mode) so outdoor students run for covered corridors in rain!
 */

const WEATHER_MODES = [
  {
    id: 'SUNNY',
    label: '☀️ 晴天',
    sky: new THREE.Color(0x9ac8f0),
    fog: new THREE.Color(0xcde2f5),
    sunColor: new THREE.Color(0xfff6e5),
    sunIntensity: 2.35,
    sunPos: new THREE.Vector3(62, 82, 48),
  },
  {
    id: 'SUNSET',
    label: '🌅 黃昏',
    sky: new THREE.Color(0xf29f6d),
    fog: new THREE.Color(0xf7c59f),
    sunColor: new THREE.Color(0xffb36b),
    sunIntensity: 1.95,
    sunPos: new THREE.Vector3(-74, 34, 42),
  },
  {
    id: 'RAIN',
    label: '🌧️ 微雨',
    sky: new THREE.Color(0x889fb5),
    fog: new THREE.Color(0x9fb2c4),
    sunColor: new THREE.Color(0xdbe7f2),
    sunIntensity: 1.25,
    sunPos: new THREE.Vector3(45, 70, 35),
  },
];

export class CampusWeatherSystem {
  constructor({ scene, sunLight, onWeatherChange }) {
    this.scene = scene;
    this.sunLight = sunLight;
    this.onWeatherChange = onWeatherChange;
    this.isMobile = isMobileDevice();

    this.modeIndex = 0; // Starts SUNNY
    this.currentMode = WEATHER_MODES[0];
    this.userOverride = false;

    this._curSky = WEATHER_MODES[0].sky.clone();
    this._curFog = WEATHER_MODES[0].fog.clone();
    this._curSunColor = WEATHER_MODES[0].sunColor.clone();

    this._buildRainSystem();
    this._bindUI();
  }

  _buildRainSystem() {
    // Single LineSegments draw call: 350 streaks on mobile, 850 on desktop
    this.rainCount = this.isMobile ? 350 : 850;
    this.boxW = 38;
    this.boxH = 24;
    this.boxD = 38;

    const positions = new Float32Array(this.rainCount * 2 * 3);
    this.rainOffsets = new Float32Array(this.rainCount * 3);
    this.rainSpeeds = new Float32Array(this.rainCount);

    for (let i = 0; i < this.rainCount; i++) {
      this.rainOffsets[i * 3] = (Math.random() - 0.5) * this.boxW;
      this.rainOffsets[i * 3 + 1] = Math.random() * this.boxH;
      this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * this.boxD;
      this.rainSpeeds[i] = 16.0 + Math.random() * 6.0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.LineBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });

    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);
  }

  _bindUI() {
    this.btnEl = document.getElementById('btn-weather-toggle');
    if (this.btnEl) {
      this.btnEl.textContent = this.currentMode.label;
      this.btnEl.addEventListener('click', (e) => {
        e.stopPropagation();
        this.userOverride = true;
        this.cycleWeather();
      });
    }
  }

  cycleWeather() {
    this.modeIndex = (this.modeIndex + 1) % WEATHER_MODES.length;
    this.setWeather(WEATHER_MODES[this.modeIndex].id);
  }

  setWeather(weatherId) {
    const idx = WEATHER_MODES.findIndex((m) => m.id === weatherId);
    if (idx < 0) return;
    this.modeIndex = idx;
    this.currentMode = WEATHER_MODES[idx];

    if (this.btnEl) {
      this.btnEl.textContent = this.currentMode.label;
      this.btnEl.classList.toggle('rain-active', weatherId === 'RAIN');
      this.btnEl.classList.toggle('sunset-active', weatherId === 'SUNSET');
    }

    this.rainLines.visible = weatherId === 'RAIN';
    if (this.onWeatherChange) {
      this.onWeatherChange(weatherId);
    }
  }

  update(dt, camera) {
    const target = this.currentMode;
    const lerpSpeed = Math.min(1, dt * 2.4);

    // Smoothly transition sky, fog & sunlight (when user explicitly toggles weather or in rain/sunset)
    if (this.userOverride || target.id !== 'SUNNY') {
      this._curSky.lerp(target.sky, lerpSpeed);
      this._curFog.lerp(target.fog, lerpSpeed);
      this._curSunColor.lerp(target.sunColor, lerpSpeed);

      if (this.scene.background && this.scene.background.isColor) {
        this.scene.background.copy(this._curSky);
      } else {
        this.scene.background = this._curSky.clone();
      }
      if (this.scene.fog) {
        this.scene.fog.color.copy(this._curFog);
      }
      if (this.sunLight) {
        this.sunLight.color.copy(this._curSunColor);
        this.sunLight.intensity = THREE.MathUtils.lerp(
          this.sunLight.intensity,
          target.sunIntensity,
          lerpSpeed
        );
        this.sunLight.position.lerp(target.sunPos, lerpSpeed);
      }
    }

    // Update single-draw-call rain streaks around active camera
    if (this.rainLines.visible && camera) {
      const posAttr = this.rainLines.geometry.attributes.position;
      const arr = posAttr.array;
      const cx = camera.position.x;
      const cz = camera.position.z;
      const baseY = Math.max(0, camera.position.y - 8);
      const streakLen = 0.72;
      const windX = 0.14;

      for (let i = 0; i < this.rainCount; i++) {
        let ry = this.rainOffsets[i * 3 + 1] - this.rainSpeeds[i] * dt;
        if (ry < 0) ry += this.boxH;
        this.rainOffsets[i * 3 + 1] = ry;

        const x = cx + this.rainOffsets[i * 3];
        const y = baseY + ry;
        const z = cz + this.rainOffsets[i * 3 + 2];

        const baseIdx = i * 6;
        arr[baseIdx] = x;
        arr[baseIdx + 1] = y;
        arr[baseIdx + 2] = z;
        arr[baseIdx + 3] = x + windX;
        arr[baseIdx + 4] = y - streakLen;
        arr[baseIdx + 5] = z;
      }
      posAttr.needsUpdate = true;
    }
  }
}
