import * as THREE from 'three';
import { isMobileDevice } from './scene.js';

/**
 * Phase 5: 10 Auto-Random Weathers (every 60s) + 4 Sequential Seasons (every 300s)
 * - Strictly single-pool rain LineSegments + single-pool seasonal Points
 *   (Mobile hard cap: <= 300 particles; Desktop: <= 750 particles)
 * - Zero Geometry/Texture allocation on weather or season switches (zero memory leaks!)
 * - Smooth 3.5-4.0s color/fog/sunlight/foliage lerp transitions
 * - Winter special: RAIN & SUNSHOWER automatically transform into drifting white snow (❄️ 冬日飄雪)
 */

export const SEASONS = [
  {
    id: 'SPRING',
    label: '🌸 春季',
    grass: new THREE.Color(0x4f8a42),
    foliageLight: new THREE.Color(0xf497b6), // Sakura / Bauhinia pink canopy blooms!
    foliageGreen: new THREE.Color(0x3a6b35),
    foliageDark: new THREE.Color(0x274d25),
    particleColor: new THREE.Color(0xffb7cf), // Pink flower petals
    sunTint: new THREE.Color(0xfff8ef),
  },
  {
    id: 'SUMMER',
    label: '☀️ 夏季',
    grass: new THREE.Color(0x3f6f33),
    foliageLight: new THREE.Color(0x3e7336),
    foliageGreen: new THREE.Color(0x264d24),
    foliageDark: new THREE.Color(0x1c3a1b),
    particleColor: new THREE.Color(0x86efac), // Fresh green leaves
    sunTint: new THREE.Color(0xfff5e0),
  },
  {
    id: 'AUTUMN',
    label: '🍁 秋季',
    grass: new THREE.Color(0x6d7538),
    foliageLight: new THREE.Color(0xd9532f), // Maple red
    foliageGreen: new THREE.Color(0xe09f3e), // Golden orange
    foliageDark: new THREE.Color(0x9c6615),  // Warm amber
    particleColor: new THREE.Color(0xf97316), // Autumn falling leaves
    sunTint: new THREE.Color(0xffebd2),
  },
  {
    id: 'WINTER',
    label: '❄️ 冬季',
    grass: new THREE.Color(0x4b6b5c),
    foliageLight: new THREE.Color(0xdce7f0), // Silver frosty tips
    foliageGreen: new THREE.Color(0x3b6978), // Cool winter pine
    foliageDark: new THREE.Color(0x244855),  // Deep spruce
    particleColor: new THREE.Color(0xffffff), // Snowflakes
    sunTint: new THREE.Color(0xeaf4ff),
  },
];

export const WEATHERS = [
  {
    id: 'SUNNY',
    label: '☀️ 晴朗藍天',
    sky: new THREE.Color(0x8fc5f2),
    fog: new THREE.Color(0xcde2f5),
    fogDensity: 0.0014,
    sunColor: new THREE.Color(0xfff6e5),
    sunIntensity: 2.38,
    sunPos: new THREE.Vector3(62, 82, 48),
    cloudOpacity: 0.0,
    rainRatio: 0.0,
    breeze: false,
    rainbow: false,
    storm: false,
  },
  {
    id: 'PARTLY_CLOUDY',
    label: '⛅ 晴間多雲',
    sky: new THREE.Color(0xa6cff0),
    fog: new THREE.Color(0xd4e4f2),
    fogDensity: 0.0018,
    sunColor: new THREE.Color(0xfff7ec),
    sunIntensity: 2.05,
    sunPos: new THREE.Vector3(56, 78, 46),
    cloudOpacity: 0.85,
    cloudTint: new THREE.Color(0xffffff),
    rainRatio: 0.0,
    breeze: false,
    rainbow: false,
    storm: false,
  },
  {
    id: 'OVERCAST',
    label: '☁️ 陰天多雲',
    sky: new THREE.Color(0x9aaec2),
    fog: new THREE.Color(0xb4c4d4),
    fogDensity: 0.0028,
    sunColor: new THREE.Color(0xe5eef7),
    sunIntensity: 1.45,
    sunPos: new THREE.Vector3(44, 72, 36),
    cloudOpacity: 0.92,
    cloudTint: new THREE.Color(0xdbe4ee),
    rainRatio: 0.0,
    breeze: false,
    rainbow: false,
    storm: false,
  },
  {
    id: 'BREEZE',
    label: '💨 舒爽微風',
    sky: new THREE.Color(0x9fd2f5),
    fog: new THREE.Color(0xd1e8f7),
    fogDensity: 0.0016,
    sunColor: new THREE.Color(0xfff9ee),
    sunIntensity: 2.2,
    sunPos: new THREE.Vector3(60, 80, 44),
    cloudOpacity: 0.45,
    cloudTint: new THREE.Color(0xffffff),
    rainRatio: 0.0,
    breeze: true,
    rainbow: false,
    storm: false,
  },
  {
    id: 'MIST',
    label: '🌫️ 清晨薄霧',
    sky: new THREE.Color(0xd9e4ec),
    fog: new THREE.Color(0xe6edf2),
    fogDensity: 0.0072,
    sunColor: new THREE.Color(0xfff7ea),
    sunIntensity: 1.65,
    sunPos: new THREE.Vector3(70, 46, 38),
    cloudOpacity: 0.35,
    cloudTint: new THREE.Color(0xf1f5f9),
    rainRatio: 0.0,
    breeze: false,
    rainbow: false,
    storm: false,
  },
  {
    id: 'SUNSET',
    label: '🌅 晚霞金光',
    sky: new THREE.Color(0xf29f6d),
    fog: new THREE.Color(0xf7c59f),
    fogDensity: 0.0024,
    sunColor: new THREE.Color(0xffb066),
    sunIntensity: 1.95,
    sunPos: new THREE.Vector3(-76, 32, 42),
    cloudOpacity: 0.55,
    cloudTint: new THREE.Color(0xffd2b3),
    rainRatio: 0.0,
    breeze: false,
    rainbow: false,
    storm: false,
  },
  {
    id: 'SUNSHOWER',
    label: '🌦️ 太陽雨',
    sky: new THREE.Color(0xa6cceb),
    fog: new THREE.Color(0xc9dff0),
    fogDensity: 0.0022,
    sunColor: new THREE.Color(0xfff2d6),
    sunIntensity: 2.05,
    sunPos: new THREE.Vector3(58, 72, 42),
    cloudOpacity: 0.65,
    cloudTint: new THREE.Color(0xf1f5f9),
    rainRatio: 0.5,
    breeze: false,
    rainbow: false,
    storm: false,
  },
  {
    id: 'RAIN',
    label: '🌧️ 綿綿細雨',
    sky: new THREE.Color(0x889fb5),
    fog: new THREE.Color(0x9fb2c4),
    fogDensity: 0.0038,
    sunColor: new THREE.Color(0xdbe7f2),
    sunIntensity: 1.25,
    sunPos: new THREE.Vector3(45, 70, 35),
    cloudOpacity: 0.9,
    cloudTint: new THREE.Color(0xcbd5e1),
    rainRatio: 0.85,
    breeze: false,
    rainbow: false,
    storm: false,
  },
  {
    id: 'STORM',
    label: '⛈️ 雷陣雨',
    sky: new THREE.Color(0x4b5c73),
    fog: new THREE.Color(0x5e7087),
    fogDensity: 0.0052,
    sunColor: new THREE.Color(0xb8c9dc),
    sunIntensity: 0.92,
    sunPos: new THREE.Vector3(38, 66, 30),
    cloudOpacity: 1.0,
    cloudTint: new THREE.Color(0x64748b),
    rainRatio: 1.0,
    breeze: false,
    rainbow: false,
    storm: true,
  },
  {
    id: 'RAINBOW',
    label: '🌈 雨後彩虹',
    sky: new THREE.Color(0x88c8f7),
    fog: new THREE.Color(0xc8e6fa),
    fogDensity: 0.0016,
    sunColor: new THREE.Color(0xfff9ea),
    sunIntensity: 2.3,
    sunPos: new THREE.Vector3(64, 76, 46),
    cloudOpacity: 0.45,
    cloudTint: new THREE.Color(0xffffff),
    rainRatio: 0.0,
    breeze: false,
    rainbow: true,
    storm: false,
  },
];

let _thunderCtx = null;
function playSoftDistantThunder() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!_thunderCtx) _thunderCtx = new AudioCtx();
    if (_thunderCtx.state === 'suspended') _thunderCtx.resume().catch(() => {});
    const ctx = _thunderCtx;
    const now = ctx.currentTime;
    const dur = 1.65;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.sin((i / data.length) * Math.PI) * Math.exp(-i / (data.length * 0.55));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(115, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(lpf);
    lpf.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  } catch {
    // Ignore mobile audio restrictions
  }
}

function createSoftCloudTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 128);
  const drawPuff = (x, y, r) => {
    const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.92)');
    g.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  drawPuff(82, 76, 46);
  drawPuff(128, 56, 56);
  drawPuff(176, 74, 46);
  drawPuff(128, 82, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRainbowTexture() {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0.0, 'rgba(239,68,68,0)');
  g.addColorStop(0.14, 'rgba(239,68,68,0.68)');
  g.addColorStop(0.28, 'rgba(249,115,22,0.68)');
  g.addColorStop(0.42, 'rgba(250,204,21,0.68)');
  g.addColorStop(0.56, 'rgba(34,197,94,0.65)');
  g.addColorStop(0.70, 'rgba(59,130,246,0.65)');
  g.addColorStop(0.84, 'rgba(139,92,246,0.62)');
  g.addColorStop(1.0, 'rgba(139,92,246,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CampusWeatherSystem {
  constructor({ scene, sunLight, skyDome, mats, isMutedFn, onWeatherChange, onSeasonChange }) {
    this.scene = scene;
    this.sunLight = sunLight;
    this.skyDome = skyDome;
    this.mats = mats;
    this.isMutedFn = isMutedFn;
    this.onWeatherChange = onWeatherChange;
    this.onSeasonChange = onSeasonChange;
    this.isMobile = isMobileDevice();

    // Timers (60s weather cycle, 300s season cycle)
    this.WEATHER_INTERVAL = 60;
    this.SEASON_INTERVAL = 300;
    this.weatherTimer = this.WEATHER_INTERVAL;
    this.seasonTimer = this.SEASON_INTERVAL;
    this.autoPaused = false;

    this.seasonIndex = 0; // Starts 🌸 SPRING
    this.weatherIndex = 0; // Starts ☀️ SUNNY
    this.currentSeason = SEASONS[0];
    this.currentMode = WEATHERS[0];

    // Smooth interpolation state
    this._curSky = WEATHERS[0].sky.clone();
    this._curFog = WEATHERS[0].fog.clone();
    this._curSunColor = WEATHERS[0].sunColor.clone();
    this._curFogDensity = WEATHERS[0].fogDensity;
    this._targetSunColor = new THREE.Color();

    // Lightning state for STORM
    this._lightningCooldown = 10 + Math.random() * 8;
    this._lightningFlash = 0;

    // Ensure FogExp2 for smooth mist transitions
    this.scene.fog = new THREE.FogExp2(this._curFog.getHex(), this._curFogDensity);

    this._buildSkyClouds();
    this._buildRainbowArc();
    this._buildRainPool();
    this._buildSeasonalPointsPool();
    this._bindUI();
    this._syncUI();
  }

  _buildSkyClouds() {
    this.cloudGroup = new THREE.Group();
    const tex = createSoftCloudTexture();
    this.cloudMat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.clouds = [];
    const count = this.isMobile ? 5 : 9;
    for (let i = 0; i < count; i++) {
      const sp = new THREE.Sprite(this.cloudMat);
      sp.position.set(
        -95 + (i / count) * 190 + (Math.random() - 0.5) * 18,
        42 + (i % 3) * 6,
        -70 + (i % 4) * 42
      );
      const sc = 26 + (i % 3) * 9;
      sp.scale.set(sc * 1.9, sc, 1);
      this.cloudGroup.add(sp);
      this.clouds.push({ sp, speed: 1.6 + (i % 3) * 0.55 });
    }
    this.scene.add(this.cloudGroup);
  }

  _buildRainbowArc() {
    const tex = createRainbowTexture();
    // Large gentle semi-circular arch over SE/NE sky
    const geo = new THREE.RingGeometry(58, 70, 48, 1, 0, Math.PI);
    this.rainbowMat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.rainbowMesh = new THREE.Mesh(geo, this.rainbowMat);
    this.rainbowMesh.position.set(38, 2, -55);
    this.rainbowMesh.rotation.y = -0.32;
    this.rainbowMesh.visible = false;
    this.scene.add(this.rainbowMesh);
  }

  _buildRainPool() {
    // Hard cap: 300 on mobile, 750 on desktop
    this.maxParticles = this.isMobile ? 300 : 750;
    this.boxW = 38;
    this.boxH = 24;
    this.boxD = 38;

    const positions = new Float32Array(this.maxParticles * 2 * 3);
    this.rainOffsets = new Float32Array(this.maxParticles * 3);
    this.rainSpeeds = new Float32Array(this.maxParticles);

    for (let i = 0; i < this.maxParticles; i++) {
      this.rainOffsets[i * 3] = (Math.random() - 0.5) * this.boxW;
      this.rainOffsets[i * 3 + 1] = Math.random() * this.boxH;
      this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * this.boxD;
      this.rainSpeeds[i] = 16.5 + Math.random() * 6.5;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });

    this.rainLines = new THREE.LineSegments(geo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);
  }

  _buildSeasonalPointsPool() {
    // Shared single THREE.Points pool for Petals / Leaves / Snowflakes (<= 300 mobile, <= 750 desktop)
    const count = this.maxParticles;
    const positions = new Float32Array(count * 3);
    this.flakeOffsets = new Float32Array(count * 3);
    this.flakeSeeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      this.flakeOffsets[i * 3] = (Math.random() - 0.5) * this.boxW;
      this.flakeOffsets[i * 3 + 1] = Math.random() * this.boxH;
      this.flakeOffsets[i * 3 + 2] = (Math.random() - 0.5) * this.boxD;
      this.flakeSeeds[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    this.flakeMat = new THREE.PointsMaterial({
      color: 0xffb7cf,
      size: this.isMobile ? 0.24 : 0.21,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });

    this.flakePoints = new THREE.Points(geo, this.flakeMat);
    this.flakePoints.frustumCulled = false;
    this.flakePoints.visible = false;
    this.scene.add(this.flakePoints);
  }

  _bindUI() {
    this.btnEl = document.getElementById('btn-weather-toggle');
    this.pillWeatherEl = document.getElementById('tw-pill-weather');
    this.popEl = document.getElementById('time-weather-backdrop');
    this.countdownEl = document.getElementById('weather-countdown-text');
    this.btnNextWeather = document.getElementById('btn-next-weather');
    this.btnNextSeason = document.getElementById('btn-next-season');
    this.btnPauseAuto = document.getElementById('btn-pause-weather');

    this.btnNextWeather?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.pickRandomNextWeather();
    });

    this.btnNextSeason?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.advanceSeason();
    });

    this.btnPauseAuto?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.autoPaused = !this.autoPaused;
      if (this.btnPauseAuto) {
        this.btnPauseAuto.textContent = this.autoPaused ? '▶️ 繼續自動變換' : '⏸️ 暫停自動變換';
      }
    });
  }

  _isWinterSnow() {
    return (
      this.currentSeason.id === 'WINTER' &&
      (this.currentMode.id === 'RAIN' || this.currentMode.id === 'SUNSHOWER')
    );
  }

  _getDisplayWeatherLabel() {
    if (this._isWinterSnow()) return '❄️ 冬日飄雪';
    return this.currentMode.label;
  }

  _syncUI() {
    const wLabel = this._getDisplayWeatherLabel();
    if (this.btnEl) {
      this.btnEl.textContent = `${this.currentSeason.label} · ${wLabel}`;
      this.btnEl.classList.toggle('rain-active', this.currentMode.rainRatio > 0);
      this.btnEl.classList.toggle('sunset-active', this.currentMode.id === 'SUNSET');
    }
    if (this.pillWeatherEl) {
      // Compact 2-emoji season + weather badge for mobile top capsule
      const sIcon = this.currentSeason.label.split(' ')[0];
      const wIcon = wLabel.split(' ')[0];
      this.pillWeatherEl.textContent = `${sIcon}${wIcon}`;
    }
  }

  pickRandomNextWeather() {
    // Weighted random (Summer favors Sunny, Sunshower, Storm, Rainbow slightly more)
    const candidates = WEATHERS.filter((_, idx) => idx !== this.weatherIndex);
    let pool = candidates;
    if (this.currentSeason.id === 'SUMMER') {
      const summerFav = candidates.filter((w) =>
        ['SUNNY', 'SUNSHOWER', 'STORM', 'RAINBOW'].includes(w.id)
      );
      pool = [...candidates, ...summerFav];
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    this.setWeather(chosen.id);
    this.weatherTimer = this.WEATHER_INTERVAL;
  }

  advanceSeason() {
    this.seasonIndex = (this.seasonIndex + 1) % SEASONS.length;
    this.currentSeason = SEASONS[this.seasonIndex];
    this.seasonTimer = this.SEASON_INTERVAL;
    this._syncUI();
    if (this.onSeasonChange) this.onSeasonChange(this.currentSeason.id);
  }

  setWeather(weatherId) {
    const idx = WEATHERS.findIndex((w) => w.id === weatherId);
    if (idx < 0) return;
    this.weatherIndex = idx;
    this.currentMode = WEATHERS[idx];
    this._syncUI();
    if (this.onWeatherChange) {
      this.onWeatherChange(this._isWinterSnow() ? 'SNOW' : weatherId);
    }
  }

  update(dt, camera) {
    // 1. Auto-cycling timers (60s weather, 300s season)
    if (!this.autoPaused) {
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this.pickRandomNextWeather();
      }
      this.seasonTimer -= dt;
      if (this.seasonTimer <= 0) {
        this.advanceSeason();
      }
    }

    if (this.countdownEl && this.popEl && !this.popEl.classList.contains('hidden')) {
      const wSec = Math.max(0, Math.ceil(this.weatherTimer));
      const sMin = Math.floor(Math.max(0, this.seasonTimer) / 60);
      const sSec = Math.floor(Math.max(0, this.seasonTimer) % 60);
      this.countdownEl.textContent = `下次天氣：${wSec}s ｜ 下次季節：${sMin}m ${String(sSec).padStart(2, '0')}s`;
    }

    const w = this.currentMode;
    const s = this.currentSeason;
    const lerpW = Math.min(1, dt * 0.95); // ~3.5s smooth transition
    const lerpS = Math.min(1, dt * 0.8);  // ~4.0s smooth seasonal foliage transition

    // 2. Smoothly lerp Seasonal Foliage & Grass Materials (zero mesh rebuilding!)
    if (this.mats) {
      this.mats.grassGround?.color.lerp(s.grass, lerpS);
      this.mats.foliageLight?.color.lerp(s.foliageLight, lerpS);
      this.mats.foliageGreen?.color.lerp(s.foliageGreen, lerpS);
      this.mats.foliageDark?.color.lerp(s.foliageDark, lerpS);
    }

    // 3. Distant Lightning Flash + Soft Web Audio Thunder during STORM
    if (w.storm) {
      this._lightningCooldown -= dt;
      if (this._lightningCooldown <= 0) {
        this._lightningCooldown = 10 + Math.random() * 8;
        this._lightningFlash = 1.0;
        if (!this.isMutedFn?.()) {
          playSoftDistantThunder();
        }
      }
    }
    if (this._lightningFlash > 0) {
      this._lightningFlash = Math.max(0, this._lightningFlash - dt * 3.8);
    }

    // 4. Smooth Sky, Fog & Directional Sun transitions
    this._curSky.lerp(w.sky, lerpW);
    this._curFog.lerp(w.fog, lerpW);
    this._targetSunColor.copy(w.sunColor).lerp(s.sunTint, 0.25);
    this._curSunColor.lerp(this._targetSunColor, lerpW);
    this._curFogDensity = THREE.MathUtils.lerp(this._curFogDensity, w.fogDensity, lerpW);

    if (this.scene.background && this.scene.background.isColor) {
      this.scene.background.copy(this._curSky);
      if (this._lightningFlash > 0) {
        this.scene.background.lerp(new THREE.Color(0xdbeafe), this._lightningFlash * 0.45);
      }
    } else {
      this.scene.background = this._curSky.clone();
    }

    // Sync Gradient Sky Dome (horizon = soft fog tint, zenith = richer sky color)
    if (this.skyDome?.material?.uniforms) {
      const u = this.skyDome.material.uniforms;
      u.uHorizonColor.value.copy(this._curFog);
      u.uZenithColor.value.copy(this._curSky).multiplyScalar(0.84);
      if (this._lightningFlash > 0) {
        u.uZenithColor.value.lerp(new THREE.Color(0xe0f2fe), this._lightningFlash * 0.5);
      }
    }

    if (this.scene.fog) {
      this.scene.fog.color.copy(this._curFog);
      if ('density' in this.scene.fog) this.scene.fog.density = this._curFogDensity;
    }

    if (this.sunLight) {
      this.sunLight.color.copy(this._curSunColor);
      this.sunLight.intensity =
        THREE.MathUtils.lerp(this.sunLight.intensity, w.sunIntensity, lerpW) +
        this._lightningFlash * 0.9;
      this.sunLight.position.lerp(w.sunPos, lerpW);
    }

    // 5. High-Altitude Drifting Clouds
    this.cloudMat.opacity = THREE.MathUtils.lerp(this.cloudMat.opacity, w.cloudOpacity, lerpW);
    if (w.cloudTint) this.cloudMat.color.lerp(w.cloudTint, lerpW);
    this.cloudGroup.visible = this.cloudMat.opacity > 0.02;
    if (this.cloudGroup.visible) {
      for (const c of this.clouds) {
        c.sp.position.x += c.speed * dt;
        if (c.sp.position.x > 110) c.sp.position.x = -110;
      }
    }

    // 6. Rainbow Arch (RAINBOW weather)
    const targetRainbowOp = w.rainbow ? 0.72 : 0.0;
    this.rainbowMat.opacity = THREE.MathUtils.lerp(this.rainbowMat.opacity, targetRainbowOp, lerpW);
    this.rainbowMesh.visible = this.rainbowMat.opacity > 0.02;

    // 7. Single-Pool Rain Streaks vs. Seasonal Petals/Leaves/Winter Snow
    const isWinterSnow = this._isWinterSnow();
    const showRain = w.rainRatio > 0 && !isWinterSnow;
    const showFlakes = w.breeze || isWinterSnow;

    this.rainLines.visible = showRain;
    if (showRain && camera) {
      const activeCount = Math.floor(this.maxParticles * w.rainRatio);
      this.rainLines.geometry.setDrawRange(0, activeCount * 2);
      const arr = this.rainLines.geometry.attributes.position.array;
      const cx = camera.position.x;
      const cz = camera.position.z;
      const baseY = Math.max(0, camera.position.y - 8);
      const streakLen = w.storm ? 0.95 : 0.68;
      const windX = w.storm ? 0.36 : 0.12;

      for (let i = 0; i < activeCount; i++) {
        let ry = this.rainOffsets[i * 3 + 1] - this.rainSpeeds[i] * dt;
        if (ry < 0) ry += this.boxH;
        this.rainOffsets[i * 3 + 1] = ry;

        const x = cx + this.rainOffsets[i * 3];
        const y = baseY + ry;
        const z = cz + this.rainOffsets[i * 3 + 2];
        const b = i * 6;
        arr[b] = x;
        arr[b + 1] = y;
        arr[b + 2] = z;
        arr[b + 3] = x + windX;
        arr[b + 4] = y - streakLen;
        arr[b + 5] = z;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }

    this.flakePoints.visible = showFlakes;
    if (showFlakes && camera) {
      const targetColor = isWinterSnow ? new THREE.Color(0xffffff) : s.particleColor;
      this.flakeMat.color.lerp(targetColor, lerpW);
      const activeCount = isWinterSnow ? this.maxParticles : Math.floor(this.maxParticles * 0.65);
      this.flakePoints.geometry.setDrawRange(0, activeCount);
      const arr = this.flakePoints.geometry.attributes.position.array;
      const cx = camera.position.x;
      const cz = camera.position.z;
      const baseY = Math.max(0, camera.position.y - 6);
      const fallSpeed = isWinterSnow ? 2.1 : 1.6;
      const driftX = isWinterSnow ? 0.6 : 3.2;

      for (let i = 0; i < activeCount; i++) {
        let ox = this.flakeOffsets[i * 3] + driftX * dt;
        let oy = this.flakeOffsets[i * 3 + 1] - fallSpeed * dt;
        if (ox > this.boxW / 2) ox -= this.boxW;
        if (oy < 0) oy += this.boxH;
        this.flakeOffsets[i * 3] = ox;
        this.flakeOffsets[i * 3 + 1] = oy;

        const sway = Math.sin(oy * 1.4 + this.flakeSeeds[i]) * 0.55;
        arr[i * 3] = cx + ox + sway;
        arr[i * 3 + 1] = baseY + oy;
        arr[i * 3 + 2] = cz + this.flakeOffsets[i * 3 + 2] + Math.cos(oy + this.flakeSeeds[i]) * 0.4;
      }
      this.flakePoints.geometry.attributes.position.needsUpdate = true;
    }
  }
}
