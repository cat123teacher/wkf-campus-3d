import * as THREE from 'three';
import { isMobileDevice } from './scene.js';

/**
 * Cozy Hong Kong Sunlight Campus Atmosphere (src/cozyAtmosphere.js)
 * - 8 lightweight flapping dual-wing butterflies (white / pastel yellow / sky blue, castShadow = false)
 * - Soft floating golden sunbeam dust motes in NE Atrium skylight (<= 22 mobile / 44 desktop)
 * - Gentle distant Web Audio birdsong chirps every 9-15s (respects mute, voiceManager & flagCeremony)
 */

let _birdAudioCtx = null;
function playSoftBirdChirp() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!_birdAudioCtx) _birdAudioCtx = new AudioCtx();
    if (_birdAudioCtx.state === 'suspended') return; // Only play after user interaction unlock
    const ctx = _birdAudioCtx;
    const now = ctx.currentTime;

    const chirps = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < chirps; i++) {
      const t = now + i * (0.18 + Math.random() * 0.08);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const baseF = 2400 + Math.random() * 900;
      osc.frequency.setValueAtTime(baseF, t);
      osc.frequency.exponentialRampToValueAtTime(baseF * 1.38, t + 0.055);
      osc.frequency.exponentialRampToValueAtTime(baseF * 0.92, t + 0.11);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.022, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);

      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    }
  } catch {
    // Ignore audio errors
  }
}

export class CampusCozyAtmosphere {
  constructor({ scene, gfGroup, weatherSystem, voiceManager, flagCeremony, isMutedFn }) {
    this.scene = scene;
    this.gfGroup = gfGroup;
    this.weather = weatherSystem;
    this.voice = voiceManager;
    this.flagCeremony = flagCeremony;
    this.isMutedFn = isMutedFn || (() => false);
    this.isMobile = isMobileDevice();

    this.butterflies = [];
    this.birdTimer = 8 + Math.random() * 6;

    this._buildButterflies();
    this._buildSunbeamDust();
  }

  _buildButterflies() {
    const colors = [0xffffff, 0xfef08a, 0xbae6fd, 0xfbcfe8];
    const wingGeo = new THREE.PlaneGeometry(0.14, 0.11);
    wingGeo.translate(0.07, 0, 0);

    // 3 cozy flower hubs: South Main Plaza planter, NE Atrium North bed, NE Atrium South bed
    const hubs = [
      { x: -16.8, y: 1.15, z: 35.8, r: 1.6 },
      { x: -16.2, y: 1.25, z: 35.4, r: 1.4 },
      { x: 22.0, y: 1.2, z: -21.2, r: 2.2 },
      { x: 22.5, y: 1.35, z: -27.2, r: 2.0 },
      { x: 36.5, y: 1.2, z: -21.2, r: 2.2 },
      { x: 36.2, y: 1.4, z: -27.2, r: 2.0 },
      { x: -28.0, y: 1.5, z: 1.0, r: 2.8 },
      { x: 29.0, y: 1.6, z: -24.0, r: 3.0 },
    ];

    const count = this.isMobile ? 6 : 8;
    for (let i = 0; i < count; i++) {
      const hub = hubs[i % hubs.length];
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        side: THREE.DoubleSide,
      });

      const leftWing = new THREE.Mesh(wingGeo, mat);
      const rightWing = new THREE.Mesh(wingGeo, mat);
      rightWing.rotation.y = Math.PI;
      g.add(leftWing);
      g.add(rightWing);

      g.position.set(hub.x, hub.y, hub.z);
      this.gfGroup.add(g);

      this.butterflies.push({
        group: g,
        leftWing,
        rightWing,
        hub,
        phase: i * 1.45,
        speed: 0.75 + (i % 3) * 0.22,
      });
    }
  }

  _buildSunbeamDust() {
    const count = this.isMobile ? 22 : 44;
    const positions = new Float32Array(count * 3);
    this.dustSeeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = 17.0 + Math.random() * 24.0; // NE Atrium skylight X: 17..41
      positions[i * 3 + 1] = 0.8 + Math.random() * 7.2; // Y: 0.8..8.0
      positions[i * 3 + 2] = -28.5 + Math.random() * 9.5; // Z: -28.5..-19.0
      this.dustSeeds[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    this.dustMat = new THREE.PointsMaterial({
      color: 0xfff3b0,
      size: this.isMobile ? 0.14 : 0.12,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });

    this.dustPoints = new THREE.Points(geo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.scene.add(this.dustPoints);
  }

  update(dt, elapsed) {
    const wId = this.weather?.currentMode?.id || 'SUNNY';
    const isRainy = wId === 'RAIN' || wId === 'STORM';
    const isSunnyLike = ['SUNNY', 'PARTLY_CLOUDY', 'BREEZE', 'SUNSET', 'RAINBOW'].includes(wId);

    // 1. Butterflies flutter along soft Lissajous curves (hide when raining)
    for (const b of this.butterflies) {
      b.group.visible = !isRainy && this.gfGroup.visible;
      if (!b.group.visible) continue;

      const t = elapsed * b.speed + b.phase;
      const nx = b.hub.x + Math.sin(t) * b.hub.r;
      const nz = b.hub.z + Math.sin(t * 1.6) * (b.hub.r * 0.72);
      const ny = b.hub.y + Math.sin(t * 2.3) * 0.35;

      const dx = nx - b.group.position.x;
      const dz = nz - b.group.position.z;
      b.group.position.set(nx, ny, nz);
      if (dx * dx + dz * dz > 0.00001) {
        b.group.rotation.y = Math.atan2(dx, dz);
      }

      const flap = Math.sin(elapsed * 16.0 + b.phase) * 0.78;
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;
    }

    // 2. Golden Sunbeam Dust Motes gently rising in NE Atrium
    this.dustPoints.visible = isSunnyLike;
    if (isSunnyLike) {
      const arr = this.dustPoints.geometry.attributes.position.array;
      for (let i = 0; i < this.dustSeeds.length; i++) {
        let y = arr[i * 3 + 1] + dt * 0.18;
        if (y > 8.2) y = 0.8;
        arr[i * 3 + 1] = y;
        arr[i * 3] += Math.sin(elapsed * 0.7 + this.dustSeeds[i]) * dt * 0.12;
      }
      this.dustPoints.geometry.attributes.position.needsUpdate = true;
    }

    // 3. Gentle Distant Birdsong in pleasant weather (never interrupts voice or anthem!)
    if (isSunnyLike && !this.isMutedFn() && !this.voice?.isSpeaking && !this.flagCeremony?.active) {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.birdTimer = 9 + Math.random() * 7;
        playSoftBirdChirp();
      }
    }
  }
}
