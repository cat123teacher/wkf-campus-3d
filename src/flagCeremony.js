import * as THREE from 'three';
import { playSoftChime } from './gameState.js';

/**
 * Daily 08:05 Whole-School Flag-Raising Ceremony System (src/flagCeremony.js)
 * - 2-tier stone flagpole platform + 3 metallic flagpoles (PRC National Flag 9.5m, HKSAR Flag 8.5m, School Flag 8.5m)
 *   at SE Soccer Pitch West edge (X = 22.8, Z = 17.0, facing East +X toward the pitch)
 * - Lightweight vertex-wave wind animation (castShadow = false)
 * - Dual-safe anthem playback: prioritizes `${BASE}audio/national_anthem.mp3`, gracefully falls back to
 *   solemn Web Audio API brass-ensemble synthesized anthem (~44s) with zero errors
 * - Hybrid formation: real .glb NPCs in front rows + lightweight 72-student InstancedMesh back rows (only 4 draw calls!)
 * - Player participation (`🫡 參加升旗禮`), optional upward cinematic camera, +10 ⭐ completion reward
 */

const BASE = import.meta.env.BASE_URL || '/';

export const FLAG_PLATFORM_POS = { x: 22.8, y: 0, z: 17.0 };

// ============================================================================
// Procedural High-Res 2D Canvas Flag Textures
// ============================================================================
function drawFivePointStar(ctx, cx, cy, outerR, rotRad = -Math.PI / 2) {
  const innerR = outerR * 0.382;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = rotRad + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function createPRCFlagTexture() {
  const c = document.createElement('canvas');
  c.width = 360;
  c.height = 240;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#de2910';
  ctx.fillRect(0, 0, 360, 240);

  ctx.fillStyle = '#ffde00';
  // Big star at (5/30, 5/20) -> (60, 60), radius 36
  drawFivePointStar(ctx, 60, 60, 34, -Math.PI / 2);
  // 4 small stars angled toward the big star center
  const smalls = [
    [120, 24],
    [144, 48],
    [144, 84],
    [120, 108],
  ];
  for (const [sx, sy] of smalls) {
    const angle = Math.atan2(60 - sy, 60 - sx);
    drawFivePointStar(ctx, sx, sy, 11.5, angle);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHKSARFlagTexture() {
  const c = document.createElement('canvas');
  c.width = 360;
  c.height = 240;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#de2910';
  ctx.fillRect(0, 0, 360, 240);

  // Stylized 5-petal white Bauhinia flower at center (180, 120)
  ctx.save();
  ctx.translate(180, 120);
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 5 - Math.PI / 2);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-24, -18, -22, -62, 6, -72);
    ctx.bezierCurveTo(22, -52, 20, -18, 0, 0);
    ctx.fill();

    // Small red star inside each petal
    ctx.fillStyle = '#de2910';
    drawFivePointStar(ctx, 1, -40, 6, -Math.PI / 2);
    ctx.restore();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSchoolFlagTexture() {
  const c = document.createElement('canvas');
  c.width = 360;
  c.height = 240;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 360, 240);
  g.addColorStop(0, '#1e3a8a');
  g.addColorStop(1, '#581c87');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 360, 240);

  // Gold border trim
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 332, 212);

  // Stylized shield emblem at center
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(180, 108, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = '#1e3a8a';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('WKF', 180, 110);

  ctx.fillStyle = '#fef08a';
  ctx.font = 'bold 20px "Noto Sans TC", system-ui, sans-serif';
  ctx.fillText('HKBUAS · 王錦輝中小學', 180, 192);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// Solemn Web Audio API Brass-Ensemble Anthem Fallback (~44s)
// ============================================================================
const MARCH_NOTES = [
  // Stately ceremonial march melody (freq Hz, duration beats @ 104 BPM ~ 0.577s/beat)
  [392.0, 0.5], [523.25, 1.0], [523.25, 0.5], [523.25, 0.5], [523.25, 0.5],
  [392.0, 0.5], [440.0, 0.5], [493.88, 0.5], [523.25, 1.0], [523.25, 1.0],
  [659.25, 0.5], [587.33, 0.5], [659.25, 0.5], [783.99, 1.0], [783.99, 1.0],
  [659.25, 0.5], [587.33, 0.5], [523.25, 1.0], [440.0, 0.5], [493.88, 0.5], [523.25, 1.5],
  [392.0, 0.5], [523.25, 1.0], [659.25, 1.0], [783.99, 1.0], [659.25, 0.5], [587.33, 0.5],
  [523.25, 1.5], [587.33, 0.5], [659.25, 1.0], [659.25, 1.0],
  [783.99, 0.5], [880.0, 0.5], [783.99, 0.5], [659.25, 0.5], [587.33, 1.0], [523.25, 1.0],
  [392.0, 0.5], [523.25, 0.5], [659.25, 0.5], [783.99, 1.5],
  [880.0, 1.0], [783.99, 0.5], [659.25, 0.5], [587.33, 1.0], [659.25, 1.0],
  [523.25, 0.5], [587.33, 0.5], [659.25, 1.0], [783.99, 1.0], [783.99, 1.0],
  [659.25, 0.5], [523.25, 0.5], [587.33, 0.5], [659.25, 0.5], [783.99, 1.5],
  [523.25, 0.5], [587.33, 0.5], [659.25, 0.5], [783.99, 1.0], [523.25, 1.0],
  [659.25, 0.5], [783.99, 0.5], [1046.5, 2.0], [783.99, 1.0], [1046.5, 2.5],
];

export class CampusFlagCeremony {
  constructor({
    gfGroup,
    camera,
    playerController,
    npcManager,
    gameState,
    voiceManager,
    weatherSystem,
    scheduleManager,
    isMutedFn,
  }) {
    this.gfGroup = gfGroup;
    this.camera = camera;
    this.player = playerController;
    this.npcManager = npcManager;
    this.gameState = gameState;
    this.voice = voiceManager;
    this.weather = weatherSystem;
    this.schedule = scheduleManager;
    this.isMutedFn = isMutedFn || (() => false);

    this.active = false;
    this.phase = 'IDLE'; // 'IDLE' | 'GATHER' | 'RAISING' | 'DISMISS'
    this.phaseTimer = 0;
    this.anthemElapsed = 0;
    this.anthemDuration = 44.0;
    this.flagProgress = 1.0; // 0 = bottom, 1 = top

    this.playerParticipating = false;
    this.cinematicCam = false;
    this.rewardedThisSession = false;

    // Audio handles
    this._mp3Audio = null;
    this._synthCtx = null;
    this._synthNodes = [];

    this.flags = [];
    this.formationGroup = null;

    // DOM elements
    this.barEl = document.getElementById('ceremony-bar');
    this.statusEl = document.getElementById('ceremony-status-text');
    this.progFillEl = document.getElementById('ceremony-progress-fill');
    this.camToggleBtn = document.getElementById('btn-ceremony-cam');
    this.toastEl = document.getElementById('discovery-toast');
    this.toastTitleEl = document.getElementById('discovery-toast-title');
    this.toastDescEl = document.getElementById('discovery-toast-desc');

    this._buildFlagpolePlatform();
    this._buildBackRowInstancedFormation();
    this._bindUI();
    this._setFlagHeights(1.0);
  }

  _buildFlagpolePlatform() {
    const group = new THREE.Group();
    group.position.set(FLAG_PLATFORM_POS.x, 0, FLAG_PLATFORM_POS.z);

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.75 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.65 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.85 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.85 });
    const ropeMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

    // 2-tier stone ceremonial platform (facing East +X toward soccer pitch)
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 7.6), trimMat);
    step1.position.y = 0.11;
    group.add(step1);

    const step2 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 6.8), stoneMat);
    step2.position.y = 0.33;
    group.add(step2);

    // 3 Flagpoles: Left (HKSAR 8.5m), Center (PRC 9.5m), Right (School 8.5m)
    const specs = [
      { id: 'hksar', z: 2.2, h: 8.5, tex: createHKSARFlagTexture(), lead: 0.0 },
      { id: 'prc', z: 0.0, h: 9.5, tex: createPRCFlagTexture(), lead: 0.04 },
      { id: 'school', z: -2.2, h: 8.5, tex: createSchoolFlagTexture(), lead: 0.0 },
    ];

    for (const sp of specs) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, sp.h, 12), poleMat);
      pole.position.set(0, 0.44 + sp.h / 2, sp.z);
      group.add(pole);

      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), goldMat);
      finial.position.set(0, 0.44 + sp.h + 0.08, sp.z);
      group.add(finial);

      // Vertical pulley rope
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, sp.h - 0.5, 6), ropeMat);
      rope.position.set(0.1, 0.44 + sp.h / 2, sp.z);
      group.add(rope);

      // Flag cloth mesh (1.8m wide x 1.2m tall, 8x4 segments for smooth gentle wind wave)
      const geo = new THREE.PlaneGeometry(1.8, 1.2, 8, 4);
      // Shift pivot to hoist edge (x = 0 -> x = +1.8m flying East)
      geo.translate(0.9, 0, 0);
      const basePos = new Float32Array(geo.attributes.position.array);

      const mat = new THREE.MeshStandardMaterial({
        map: sp.tex,
        side: THREE.DoubleSide,
        roughness: 0.65,
      });
      const cloth = new THREE.Mesh(geo, mat);
      cloth.position.set(0.08, 0.44 + sp.h - 0.85, sp.z);
      group.add(cloth);

      this.flags.push({
        id: sp.id,
        cloth,
        basePos,
        minY: 2.1,
        maxY: 0.44 + sp.h - 0.72,
        lead: sp.lead,
      });
    }

    this.platformGroup = group;
    this.gfGroup.add(group);
  }

  /**
   * Lightweight 72-student back-row InstancedMesh formation (Smooth Rounded Formal Uniforms, 4 draw calls!)
   */
  _buildBackRowInstancedFormation() {
    const g = new THREE.Group();
    const count = 72; // 6 Grade columns x 12 back-row students

    const headGeo = new THREE.SphereGeometry(0.125, 10, 8);
    const shirtGeo = new THREE.CapsuleGeometry(0.145, 0.24, 5, 10); // Rounded shoulders + white formal shirt
    const lowerGeo = new THREE.CapsuleGeometry(0.135, 0.28, 4, 10); // Smooth rounded trousers / tartan skirt
    const hairGeo = new THREE.SphereGeometry(0.134, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58);

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf4c9a8, roughness: 0.62, envMapIntensity: 0.8 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6, envMapIntensity: 0.8 });
    const lowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.66, envMapIntensity: 0.78 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1918, roughness: 0.76, envMapIntensity: 0.7 });

    const instHead = new THREE.InstancedMesh(headGeo, skinMat, count);
    const instShirt = new THREE.InstancedMesh(shirtGeo, shirtMat, count);
    const instLower = new THREE.InstancedMesh(lowerGeo, lowerMat, count);
    const instHair = new THREE.InstancedMesh(hairGeo, hairMat, count);

    const dummy = new THREE.Object3D();
    const cTmp = new THREE.Color();
    let idx = 0;
    // 6 Grade columns (Z: 10.5..23.5, spacing 2.6m) behind active .glb rows (X: 33.8..42.6, spacing 1.1m)
    for (let col = 0; col < 6; col++) {
      const zBase = 10.5 + col * 2.6;
      const gradeScale = 0.86 + col * 0.045;
      for (let row = 0; row < 12; row++) {
        const subCol = row % 2;
        const depthIdx = Math.floor(row / 2);
        const x = 33.8 + depthIdx * 1.25;
        const z = zBase + (subCol === 0 ? -0.45 : 0.45);
        const isGirl = (col + row) % 2 === 1;

        dummy.rotation.set(0, -Math.PI / 2, 0); // Facing West (-X) toward 3 flagpoles
        dummy.scale.setScalar(gradeScale);

        dummy.position.set(x, 0.32 * gradeScale, z);
        dummy.updateMatrix();
        instLower.setMatrixAt(idx, dummy.matrix);
        cTmp.setHex(isGirl ? 0x1e6b7b : 0x1c2b48); // Girl blue-green tartan skirt vs Boy dark navy trousers
        instLower.setColorAt(idx, cTmp);

        dummy.position.set(x, 0.74 * gradeScale, z);
        dummy.updateMatrix();
        instShirt.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(x, 1.08 * gradeScale, z);
        dummy.updateMatrix();
        instHead.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(x, 1.11 * gradeScale, z);
        dummy.updateMatrix();
        instHair.setMatrixAt(idx, dummy.matrix);

        idx += 1;
      }
    }

    [instHead, instShirt, instLower, instHair].forEach((im) => {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.frustumCulled = false;
      g.add(im);
    });

    g.visible = false;
    this.formationGroup = g;
    this.gfGroup.add(g);
  }

  _bindUI() {
    this.camToggleBtn?.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.camToggleBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cinematicCam = !this.cinematicCam;
      this._syncCamBtn();
    });
  }

  _syncCamBtn() {
    if (!this.camToggleBtn) return;
    this.camToggleBtn.textContent = this.cinematicCam ? '🎥 自由視角' : '🎬 仰視觀禮鏡頭';
    this.camToggleBtn.classList.toggle('active', this.cinematicCam);
  }

  _setFlagHeights(progress) {
    this.flagProgress = THREE.MathUtils.clamp(progress, 0, 1);
    for (const f of this.flags) {
      const p = THREE.MathUtils.clamp(this.flagProgress + (this.flagProgress > 0 && this.flagProgress < 1 ? f.lead : 0), 0, 1);
      f.cloth.position.y = THREE.MathUtils.lerp(f.minY, f.maxY, p);
    }
  }

  _stopAnthemAudio() {
    if (this._mp3Audio) {
      try {
        this._mp3Audio.pause();
        this._mp3Audio.currentTime = 0;
      } catch {
        // ignore
      }
      this._mp3Audio = null;
    }
    for (const n of this._synthNodes) {
      try {
        n.stop();
      } catch {
        // ignore
      }
    }
    this._synthNodes = [];
  }

  async _startAnthemPlayback() {
    this._stopAnthemAudio();
    this.anthemElapsed = 0;

    // Priority 1: Check optional official MP3 at `${BASE}audio/national_anthem.mp3`
    const mp3Url = `${BASE}audio/national_anthem.mp3`;
    let useMp3 = false;
    try {
      const res = await fetch(mp3Url, { method: 'HEAD' });
      if (res.ok) useMp3 = true;
    } catch {
      useMp3 = false;
    }

    if (useMp3) {
      try {
        const audio = new Audio(mp3Url);
        audio.muted = !!this.isMutedFn();
        this._mp3Audio = audio;
        audio.addEventListener('loadedmetadata', () => {
          if (audio.duration && Number.isFinite(audio.duration)) {
            this.anthemDuration = audio.duration;
          }
        });
        await audio.play();
        return;
      } catch {
        this._mp3Audio = null;
      }
    }

    // Priority 2: Solemn Web Audio API Brass-Ensemble Synthesized Fallback (~44s)
    this.anthemDuration = 44.0;
    if (this.isMutedFn()) return;

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!this._synthCtx) this._synthCtx = new AudioCtx();
      if (this._synthCtx.state === 'suspended') this._synthCtx.resume().catch(() => {});
      const ctx = this._synthCtx;
      const beatSec = 0.56;
      let t = ctx.currentTime + 0.15;

      for (const [freq, beats] of MARCH_NOTES) {
        const dur = beats * beatSec;
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const lpf = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc1.type = 'sawtooth';
        osc2.type = 'triangle';
        osc1.frequency.setValueAtTime(freq, t);
        osc2.frequency.setValueAtTime(freq * 0.5, t); // Warm lower brass octave

        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(1150, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.085, t + 0.04);
        gain.gain.setValueAtTime(0.075, t + Math.max(0.05, dur - 0.08));
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

        osc1.connect(lpf);
        osc2.connect(lpf);
        lpf.connect(gain);
        gain.connect(ctx.destination);

        osc1.start(t);
        osc2.start(t);
        osc1.stop(t + dur + 0.02);
        osc2.stop(t + dur + 0.02);
        this._synthNodes.push(osc1, osc2);
        t += dur;
      }
      this.anthemDuration = Math.max(38, t - ctx.currentTime);
    } catch {
      // Never crash if browser blocks audio
    }
  }

  setSchedulePeriod(periodId) {
    if (periodId === 'ASSEMBLY') {
      // Shift rainy/stormy weather to PARTLY_CLOUDY so outdoor ceremony runs smoothly
      const wId = this.weather?.currentMode?.id;
      if (wId === 'RAIN' || wId === 'STORM') {
        this.weather.setWeather('PARTLY_CLOUDY');
      }

      this.active = true;
      this.phase = 'GATHER';
      this.phaseTimer = 0;
      this.anthemElapsed = 0;
      this.playerParticipating = false;
      this.cinematicCam = false;
      this._syncCamBtn();

      this._setFlagHeights(0.0);
      if (this.formationGroup) this.formationGroup.visible = true;
      this.barEl?.classList.remove('hidden');
      if (this.statusEl) this.statusEl.textContent = '🚩 升旗禮集合中：全校師生正於足球場列隊';
      if (this.progFillEl) this.progFillEl.style.width = '5%';

      this.voice?.speak('各位同學早晨，升旗禮即將開始，請大家整齊列隊到足球場集合。', 'narrator');
    } else {
      this._endCeremonyCleanup();
      // MORNING: flags wait at bottom; CLASS/RECESS/DISMISSAL: flags fly at top
      this._setFlagHeights(periodId === 'MORNING' ? 0.0 : 1.0);
    }
  }

  _endCeremonyCleanup() {
    this._stopAnthemAudio();
    this.active = false;
    this.phase = 'IDLE';
    this.playerParticipating = false;
    this.cinematicCam = false;
    this._syncCamBtn();
    this.player.setControlLocked(false);
    if (this.formationGroup) this.formationGroup.visible = false;
    this.barEl?.classList.add('hidden');
  }

  joinCeremony() {
    if (!this.active || this.playerParticipating) return;
    this.playerParticipating = true;
    this.player.clearWaypoints();
    this.player.standUp?.();
    // Place player neatly in front row facing the 3 flagpoles (-X)
    this.player.playerGroup.position.set(27.0, 0, 17.0);
    this.player.facingYaw = -Math.PI / 2;
    this.player.showBubble('🫡 肅立參加升旗禮', 3.0);
    playSoftChime(659.25, 880, 0.22);
  }

  getInteractCandidate(playerPos) {
    if (!this.active || this.playerParticipating || this.phase === 'DISMISS') return null;
    if (playerPos.y > 2.2) return null;
    // Offer `🫡 參加升旗禮` anywhere on/near SE soccer pitch & flagpole platform
    if (playerPos.x >= 16.5 && playerPos.x <= 50.0 && playerPos.z >= -1.0 && playerPos.z <= 35.0) {
      return {
        id: 'join-flag-ceremony',
        dist: 1.0,
        label: '🫡 參加升旗禮',
        onInteract: () => this.joinCeremony(),
      };
    }
    return null;
  }

  update(dt, elapsed) {
    // 1. Gentle vertex-wave wind animation for all 3 flags (always active when G/F visible!)
    if (this.gfGroup.visible) {
      for (const f of this.flags) {
        const posAttr = f.cloth.geometry.attributes.position;
        const arr = posAttr.array;
        const base = f.basePos;
        for (let i = 0; i < posAttr.count; i++) {
          const bx = base[i * 3]; // 0 at hoist pole -> 1.8 at fly tip
          const by = base[i * 3 + 1];
          const waveFactor = bx / 1.8;
          arr[i * 3 + 2] = Math.sin(elapsed * 4.5 - bx * 3.2 + by * 1.4) * 0.14 * waveFactor;
        }
        posAttr.needsUpdate = true;
      }
    }

    if (!this.active) return;

    // Sync MP3 mute toggle dynamically
    if (this._mp3Audio) {
      this._mp3Audio.muted = !!this.isMutedFn();
    }

    this.phaseTimer += dt;

    if (this.phase === 'GATHER') {
      if (this.phaseTimer >= 5.2) {
        this.phase = 'RAISING';
        this.phaseTimer = 0;
        if (this.statusEl) this.statusEl.textContent = '🚩 升旗禮進行中：全體肅立・奏唱國歌・升國旗';
        this.voice?.speak('升旗禮現在開始，全體肅立，奏唱國歌，升國旗！', 'narrator');
        this._startAnthemPlayback();
      }
    } else if (this.phase === 'RAISING') {
      let progress = 0;
      if (this._mp3Audio && this._mp3Audio.duration > 0) {
        progress = this._mp3Audio.currentTime / this._mp3Audio.duration;
      } else {
        this.anthemElapsed += dt;
        progress = this.anthemElapsed / this.anthemDuration;
      }

      this._setFlagHeights(progress);
      if (this.progFillEl) {
        this.progFillEl.style.width = `${Math.round(THREE.MathUtils.clamp(progress, 0, 1) * 100)}%`;
      }

      if (progress >= 1.0) {
        this._setFlagHeights(1.0);
        this._stopAnthemAudio();
        this.phase = 'DISMISS';
        this.phaseTimer = 0;
        if (this.statusEl) this.statusEl.textContent = '🚩 禮成！全校師生依序返回一樓課室上課';
        this.voice?.speak('禮成！請各位同學保持安靜，依序返回一樓課室準備上課。', 'narrator');

        // Trigger active .glb students to disperse toward Grand Staircase
        this.npcManager?.disperseFromAssembly?.();

        // Award +10 ⭐ once per session if player participated
        if (this.playerParticipating && !this.rewardedThisSession) {
          this.rewardedThisSession = true;
          this.gameState?.addStars(10);
          if (this.toastEl && this.toastTitleEl && this.toastDescEl) {
            this.toastTitleEl.textContent = '🫡 感謝你莊嚴參與升旗禮！（+10 ⭐）';
            this.toastDescEl.textContent = '全校同學正有序返回一樓課室準備上課。';
            this.toastEl.classList.remove('hidden');
            setTimeout(() => this.toastEl?.classList.add('hidden'), 4200);
          }
        }
      }
    } else if (this.phase === 'DISMISS') {
      if (this.phaseTimer >= 4.2) {
        if (this.schedule?.autoAdvance) {
          this.schedule.setPeriod('CLASS', true);
        } else {
          this._endCeremonyCleanup();
        }
      }
    }

    // Optional Upward Cinematic Viewing Camera (looks from behind formation up at the 3 rising flags!)
    if (this.cinematicCam && this.camera) {
      const targetPos = new THREE.Vector3(31.5, 2.8, 21.8);
      const lookY = 2.6 + this.flagProgress * 5.6;
      this.camera.position.lerp(targetPos, Math.min(1, dt * 3.0));
      this.camera.lookAt(FLAG_PLATFORM_POS.x, lookY, FLAG_PLATFORM_POS.z);
    }
  }
}
