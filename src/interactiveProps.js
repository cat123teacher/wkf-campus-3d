import * as THREE from 'three';
import { CLASSROOM_SPECS } from './campusConfig.js';

/**
 * 8 Interactive Animated, Musical & Bilingual Campus Props (src/interactiveProps.js)
 *  1. 🌈 Rainbow Musical Floor Tiles + Auto-Play Button (G/F NE Atrium Plaza)
 *  2. 🌍 Bilingual Magic Globes (1/F Grade 1-6 Classrooms, 1 per room)
 *  3. 💧 Drinking Water Fountain (G/F Central Covered Corridor)
 *  4. 🏆 Glowing Trophy Display Case (G/F Atrium Lobby)
 *  5. ♻️ Hong Kong 3-Color Recycling Bins (G/F Covered Corridor)
 *  6. 🔔 School PA Bell Control Box (G/F South Main Gate Wall)
 *  7. 🏁 Track Starting Lights & Flags + 8s Sprint Timer (G/F SE Track Start)
 *  8. 🌻 Music-Box Dancing Sunflower Planter (G/F Main Plaza Planter)
 *
 * Strict Mobile Principles:
 *  - All meshes castShadow = false; strict 24-particle shared pool
 *  - Zero external audio files (100% Web Audio API inside try...catch + voiceManager)
 *  - Dual trigger: direct tap within 8m OR bottom-right interact button within 2.5m
 */

const TILE_NOTES = [
  { freq: 261.63, color: 0xef4444, name: 'Do' },
  { freq: 293.66, color: 0xf97316, name: 'Re' },
  { freq: 329.63, color: 0xfacc15, name: 'Mi' },
  { freq: 349.23, color: 0x22c55e, name: 'Fa' },
  { freq: 392.0, color: 0x06b6d4, name: 'Sol' },
  { freq: 440.0, color: 0x3b82f6, name: 'La' },
  { freq: 493.88, color: 0x6366f1, name: 'Si' },
  { freq: 523.25, color: 0xa855f7, name: '高Do' },
];

const AUTO_SONGS = [
  [0, 0, 4, 4, 5, 5, 4, 3, 3, 2, 2, 1, 1, 0], // Twinkle Twinkle Little Star
  [2, 2, 3, 4, 4, 3, 2, 1, 0, 0, 1, 2, 2, 1, 1], // Ode to Joy
];

const BILINGUAL_WORDS = [
  { en: 'Hong Kong', zh: '香港', emoji: '🏙️' },
  { en: 'Japan', zh: '日本', emoji: '🗾' },
  { en: 'Panda', zh: '熊貓', emoji: '🐼' },
  { en: 'Library', zh: '圖書館', emoji: '📚' },
  { en: 'Rainbow', zh: '彩虹', emoji: '🌈' },
  { en: 'Soccer', zh: '足球', emoji: '⚽' },
  { en: 'Sunflower', zh: '太陽花', emoji: '🌻' },
  { en: 'Music', zh: '音樂', emoji: '🎵' },
  { en: 'Ocean', zh: '海洋', emoji: '🌊' },
  { en: 'Butterfly', zh: '蝴蝶', emoji: '🦋' },
  { en: 'Playground', zh: '操場', emoji: '🏃' },
  { en: 'Friendship', zh: '友誼', emoji: '🤝' },
];

const TROPHY_QUOTES = [
  '每一個獎盃都係同學努力練習嘅成果，你都可以做到架！',
  '團結合作加堅持不懈，你都一定可以捧起屬於自己嘅冠軍獎盃！',
  '無論學術、音樂定運動，只要用心投入，每個人都係閃亮之星！',
];

const PA_ANNOUNCEMENTS = [
  '各位同學，今日天氣好好，記得保持校園清潔呀！',
  '各位同學，一樓圖書館有好多新故事書等緊你去睇呀！',
  '各位同學，小息玩耍時記得注意安全，同同學互相禮讓！',
  '各位同學，記得多飲清水同埋好好愛護校園花草樹木呀！',
];

// ============================================================================
// Web Audio API Synthesizers (all safely wrapped in try...catch)
// ============================================================================
let _propAudioCtx = null;
function getPropAudioCtx() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!_propAudioCtx) _propAudioCtx = new AudioCtx();
    if (_propAudioCtx.state === 'suspended') _propAudioCtx.resume().catch(() => {});
    return _propAudioCtx;
  } catch {
    return null;
  }
}

function playMarimba(freq) {
  try {
    const ctx = getPropAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();
    const g2 = ctx.createGain();
    osc.type = 'sine';
    overtone.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    overtone.frequency.setValueAtTime(freq * 4, now);
    g2.gain.setValueAtTime(0.14, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.24, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.connect(gain);
    overtone.connect(g2);
    g2.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.5);
    overtone.stop(now + 0.12);
  } catch {
    // ignore
  }
}

function playWaterSound() {
  try {
    const ctx = getPropAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 1.6;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (0.6 + 0.4 * Math.sin(i * 0.004));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.setValueAtTime(1100, now);
    bpf.Q.setValueAtTime(2.5, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bpf);
    bpf.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  } catch {
    // ignore
  }
}

function playVictoryFanfare() {
  try {
    const ctx = getPropAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(1800, now + idx * 0.1);
      osc.frequency.setValueAtTime(f, now + idx * 0.1);
      g.gain.setValueAtTime(0.001, now + idx * 0.1);
      g.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.1 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.1 + 0.36);
      osc.connect(lpf);
      lpf.connect(g);
      g.connect(ctx.destination);
      osc.start(now + idx * 0.1);
      osc.stop(now + idx * 0.1 + 0.38);
    });
  } catch {
    // ignore
  }
}

function playBinDonk() {
  try {
    const ctx = getPropAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.14);
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  } catch {
    // ignore
  }
}

function playFourNoteBell() {
  try {
    const ctx = getPropAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [659.25, 523.25, 587.33, 392.0].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.24);
      g.gain.setValueAtTime(0.001, now + idx * 0.24);
      g.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.24 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.24 + 0.45);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + idx * 0.24);
      osc.stop(now + idx * 0.24 + 0.48);
    });
  } catch {
    // ignore
  }
}

function playRefereeWhistle() {
  try {
    const ctx = getPropAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2850, now);
    lfo.frequency.setValueAtTime(32, now);
    lfoGain.gain.setValueAtTime(120, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.03);
    g.gain.setValueAtTime(0.14, now + 0.48);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.65);
    lfo.stop(now + 0.65);
  } catch {
    // ignore
  }
}

function playMusicBoxMelody() {
  try {
    const ctx = getPropAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.28;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  } catch {
    // ignore
  }
}

function createMusicNoteSprite(symbol) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, 32, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.95, depthTest: false })
  );
  sp.scale.set(0.42, 0.42, 1);
  sp.visible = false;
  return sp;
}

export class CampusInteractiveProps {
  constructor({ scene, gfGroup, f1Group, playerController, gameState, voiceManager, isMutedFn }) {
    this.scene = scene;
    this.gfGroup = gfGroup;
    this.f1Group = f1Group;
    this.player = playerController;
    this.gameState = gameState;
    this.voice = voiceManager;
    this.isMutedFn = isMutedFn || (() => false);

    this.interactables = []; // { id, propType, title, floor, pos: Vector3, label, hitMesh, indicator, onTrigger }
    this.hitMeshes = [];

    // Per-prop animation states
    this.tiles = [];
    this._lastSteppedTileIdx = -1;
    this.autoPlay = { active: false, songIdx: 0, noteIdx: 0, timer: 0 };

    this.globes = [];
    this.fountainTimer = 0;
    this.trophySpinTimer = 0;
    this.bins = [];
    this.paTimer = 0;
    this.starter = { phase: 'IDLE', timer: 0, sprintTimer: 0 };
    this.flowersTimer = 0;
    this.flowerHeads = [];
    this.noteSprites = [];

    // Shared 24-particle pool (water droplets + sparkles)
    this.particlePool = [];
    this.particleIdx = 0;

    // DOM elements
    this.bilingualCardEl = document.getElementById('bilingual-card');
    this.bilingualEmojiEl = document.getElementById('bilingual-emoji');
    this.bilingualEnEl = document.getElementById('bilingual-en');
    this.bilingualZhEl = document.getElementById('bilingual-zh');
    this.sprintBarEl = document.getElementById('sprint-timer-bar');
    this.sprintTextEl = document.getElementById('sprint-timer-text');
    this.toastEl = document.getElementById('discovery-toast');
    this.toastTitleEl = document.getElementById('discovery-toast-title');
    this.toastDescEl = document.getElementById('discovery-toast-desc');

    this._createParticlePool();
    this._buildRainbowTiles();
    this._buildMagicGlobes();
    this._buildWaterFountain();
    this._buildGlowingTrophy();
    this._buildRecyclingBins();
    this._buildPABellBox();
    this._buildTrackStarter();
    this._buildDancingFlowers();
  }

  _createParticlePool() {
    const geo = new THREE.SphereGeometry(0.055, 6, 6);
    for (let i = 0; i < 24; i++) {
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 })
      );
      mesh.visible = false;
      this.scene.add(mesh);
      this.particlePool.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 0.9, gravity: 7.5 });
    }
  }

  _spawnParticle(x, y, z, vx, vy, vz, colorHex, maxLife = 0.85, gravity = 7.5) {
    const p = this.particlePool[this.particleIdx];
    this.particleIdx = (this.particleIdx + 1) % this.particlePool.length;
    p.mesh.position.set(x, y, z);
    p.mesh.material.color.setHex(colorHex);
    p.mesh.material.opacity = 0.95;
    p.vel.set(vx, vy, vz);
    p.life = maxLife;
    p.maxLife = maxLife;
    p.gravity = gravity;
    p.mesh.visible = true;
  }

  _createIndicatorRing(parent, x, y, z, colorHex = 0xfde047) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.44, 18),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.04, z);
    ring.visible = false;
    parent.add(ring);
    return ring;
  }

  _registerInteractable({ id, propType, title, floor, pos, label, hitSize = [1.4, 1.8, 1.4], hitOffsetY = 0.9, indicatorColor = 0xfde047, onTrigger }) {
    const parent = floor === '1F' ? this.f1Group : this.gfGroup;
    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(hitSize[0], hitSize[1], hitSize[2]),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitMesh.position.set(pos.x, pos.y + hitOffsetY, pos.z);
    const entry = {
      id,
      propType,
      title,
      floor,
      pos: pos.clone(),
      label,
      hitMesh,
      indicator: this._createIndicatorRing(parent, pos.x, pos.y, pos.z, indicatorColor),
      onTrigger,
    };
    hitMesh.userData.propEntry = entry;
    parent.add(hitMesh);
    this.hitMeshes.push(hitMesh);
    this.interactables.push(entry);
    return entry;
  }

  _markDiscovered(propType, title) {
    if (this.gameState?.discoverProp(propType, 2)) {
      if (this.toastEl && this.toastTitleEl && this.toastDescEl) {
        this.toastTitleEl.textContent = `✨ 發現互動驚喜：${title}！（+2 ⭐）`;
        this.toastDescEl.textContent = `已發掘 ${this.gameState.getState().discoveredProps.length} / 8 種校園驚喜物件！`;
        this.toastEl.classList.remove('hidden');
        clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(() => this.toastEl?.classList.add('hidden'), 3600);
      }
    }
  }

  // ==========================================================================
  // 1. 🌈 Rainbow Musical Floor Tiles (G/F NE Atrium Plaza: X 25.0..32.7, Z -22.2)
  // ==========================================================================
  _buildRainbowTiles() {
    const baseZ = -22.2;
    TILE_NOTES.forEach((n, idx) => {
      const tx = 25.2 + idx * 1.05;
      const mat = new THREE.MeshStandardMaterial({
        color: n.color,
        emissive: n.color,
        emissiveIntensity: 0.15,
        roughness: 0.35,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 1.35), mat);
      mesh.position.set(tx, 0.05, baseZ);
      this.gfGroup.add(mesh);

      const tileObj = { idx, x: tx, z: baseZ, mesh, mat, bounceTimer: 0 };
      this.tiles.push(tileObj);

      this._registerInteractable({
        id: `tile-${idx}`,
        propType: 'rainbow_tiles',
        title: '彩虹音樂地磚',
        floor: 'GF',
        pos: new THREE.Vector3(tx, 0, baseZ),
        label: `🌈 彈奏地磚 (${n.name})`,
        hitSize: [0.95, 0.6, 1.4],
        hitOffsetY: 0.3,
        indicatorColor: n.color,
        onTrigger: () => this._triggerTile(idx),
      });
    });

    // Auto-Play Cylinder Button beside tiles
    const btnPos = new THREE.Vector3(34.0, 0, baseZ);
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 0.85, 14),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.4 })
    );
    ped.position.set(btnPos.x, 0.42, btnPos.z);
    this.gfGroup.add(ped);

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.08, 14),
      new THREE.MeshStandardMaterial({ color: 0xec4899, emissive: 0xec4899, emissiveIntensity: 0.6 })
    );
    cap.position.set(btnPos.x, 0.88, btnPos.z);
    this.gfGroup.add(cap);

    this._registerInteractable({
      id: 'tiles-autoplay',
      propType: 'rainbow_tiles',
      title: '彩虹音樂地磚',
      floor: 'GF',
      pos: btnPos,
      label: '🎵 自動演奏地磚音樂',
      hitSize: [0.9, 1.3, 0.9],
      hitOffsetY: 0.65,
      indicatorColor: 0xec4899,
      onTrigger: () => {
        this._markDiscovered('rainbow_tiles', '彩虹音樂地磚');
        this.autoPlay.active = true;
        this.autoPlay.songIdx = (this.autoPlay.songIdx + 1) % AUTO_SONGS.length;
        this.autoPlay.noteIdx = 0;
        this.autoPlay.timer = 0.01;
      },
    });
  }

  _triggerTile(idx) {
    const t = this.tiles[idx];
    if (!t) return;
    t.bounceTimer = 0.35;
    if (!this.isMutedFn()) playMarimba(TILE_NOTES[idx].freq);
    this._markDiscovered('rainbow_tiles', '彩虹音樂地磚');
  }

  // ==========================================================================
  // 2. 🌍 Bilingual Magic Globes (1/F Grade 1-6 Classrooms, 1 per room)
  // ==========================================================================
  _buildMagicGlobes() {
    const oceanMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.3, metalness: 0.1 });
    const landMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.6 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.6 });

    for (const room of CLASSROOM_SPECS) {
      const pos = new THREE.Vector3(room.minX + 2.45, 4.2, room.minZ + 1.35);
      const stand = new THREE.Group();
      stand.position.copy(pos);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.72, 12), woodMat);
      base.position.y = 0.36;
      stand.add(base);

      const sphereGroup = new THREE.Group();
      sphereGroup.position.y = 0.96;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), oceanMat);
      sphereGroup.add(ball);
      for (const [lx, ly, lz] of [[0.14, 0.06, 0.14], [-0.15, -0.04, 0.12], [0.05, 0.12, -0.17]]) {
        const cont = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), landMat);
        cont.position.set(lx, ly, lz);
        sphereGroup.add(cont);
      }
      stand.add(sphereGroup);
      this.f1Group.add(stand);

      const globeRec = { sphereGroup, pos, spinTimer: 0 };
      this.globes.push(globeRec);

      this._registerInteractable({
        id: `globe-g${room.grade}`,
        propType: 'magic_globe',
        title: '雙語發音魔法地球儀',
        floor: '1F',
        pos,
        label: '🌍 轉動魔法地球儀',
        hitSize: [0.9, 1.4, 0.9],
        hitOffsetY: 0.7,
        indicatorColor: 0x38bdf8,
        onTrigger: () => this._triggerGlobe(globeRec),
      });
    }
  }

  _triggerGlobe(globeRec) {
    globeRec.spinTimer = 2.0;
    this._markDiscovered('magic_globe', '雙語發音魔法地球儀');
    for (let i = 0; i < 6; i++) {
      this._spawnParticle(
        globeRec.pos.x,
        globeRec.pos.y + 1.0,
        globeRec.pos.z,
        (Math.random() - 0.5) * 2.2,
        1.4 + Math.random() * 1.4,
        (Math.random() - 0.5) * 2.2,
        0xfde047,
        0.9,
        4.2
      );
    }

    const word = BILINGUAL_WORDS[Math.floor(Math.random() * BILINGUAL_WORDS.length)];
    if (this.bilingualCardEl && this.bilingualEnEl && this.bilingualZhEl) {
      if (this.bilingualEmojiEl) this.bilingualEmojiEl.textContent = word.emoji;
      this.bilingualEnEl.textContent = word.en;
      this.bilingualZhEl.textContent = word.zh;
      this.bilingualCardEl.classList.remove('hidden');
      clearTimeout(this._bilingualTimer);
      this._bilingualTimer = setTimeout(() => this.bilingualCardEl?.classList.add('hidden'), 3400);
    }
    this.voice?.speakBilingual(word.en, word.zh);
  }

  // ==========================================================================
  // 3. 💧 Drinking Water Fountain (G/F Central Covered Corridor: X 1.15, Z 10.5)
  // ==========================================================================
  _buildWaterFountain() {
    const pos = new THREE.Vector3(1.15, 0, 10.5);
    this.fountainPos = pos;
    const g = new THREE.Group();
    g.position.copy(pos);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.98, 0.56),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.6 })
    );
    body.position.y = 0.49;
    g.add(body);

    const basin = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.08, 0.48),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.2, metalness: 0.75 })
    );
    basin.position.y = 1.0;
    g.add(basin);

    const btn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.06, 10),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, emissive: 0x1d4ed8, emissiveIntensity: 0.45 })
    );
    btn.rotation.z = Math.PI / 2;
    btn.position.set(-0.25, 0.85, 0);
    g.add(btn);

    this.gfGroup.add(g);

    this._registerInteractable({
      id: 'water-fountain',
      propType: 'water_fountain',
      title: '直飲水機',
      floor: 'GF',
      pos,
      label: '💧 撳掣飲水',
      hitSize: [1.0, 1.3, 1.0],
      hitOffsetY: 0.65,
      indicatorColor: 0x38bdf8,
      onTrigger: () => {
        this.fountainTimer = 2.5;
        this._markDiscovered('water_fountain', '直飲水機');
        if (!this.isMutedFn()) playWaterSound();
        this.voice?.speak('嘩，好清涼呀！記得多飲水！', 'narrator');
      },
    });
  }

  // ==========================================================================
  // 4. 🏆 Glowing Trophy Display Case (G/F NE Atrium Trophy Cabinet: X 20.0, Z -29.8)
  // ==========================================================================
  _buildGlowingTrophy() {
    const pos = new THREE.Vector3(20.0, 0, -29.8);
    this.trophyPos = pos;

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      metalness: 0.85,
    });
    const trophy = new THREE.Group();
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.1, 0.34, 14), goldMat);
    cup.position.y = 0.25;
    trophy.add(cup);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.12, 12), goldMat);
    base.position.y = 0.06;
    trophy.add(base);
    trophy.position.set(pos.x, 1.55, pos.z);
    this.gfGroup.add(trophy);
    this.heroTrophy = trophy;

    this._registerInteractable({
      id: 'glowing-trophy',
      propType: 'glowing_trophy',
      title: '發光獎盃展示櫃',
      floor: 'GF',
      pos,
      label: '🏆 欣賞冠軍獎盃',
      hitSize: [2.4, 2.5, 1.2],
      hitOffsetY: 1.25,
      indicatorColor: 0xfacc15,
      onTrigger: () => {
        this.trophySpinTimer = 2.4;
        this._markDiscovered('glowing_trophy', '發光獎盃展示櫃');
        if (!this.isMutedFn()) playVictoryFanfare();
        for (let i = 0; i < 8; i++) {
          this._spawnParticle(
            pos.x,
            2.1,
            pos.z + 0.3,
            (Math.random() - 0.5) * 2.6,
            1.6 + Math.random() * 1.6,
            (Math.random() - 0.5) * 2.6,
            0xfde047,
            1.0,
            4.5
          );
        }
        const quote = TROPHY_QUOTES[Math.floor(Math.random() * TROPHY_QUOTES.length)];
        this.voice?.speak(quote, 'narrator');
      },
    });
  }

  // ==========================================================================
  // 5. ♻️ Hong Kong 3-Color Recycling Bins (G/F Covered Corridor: X 1.0, Z -2.0)
  // ==========================================================================
  _buildRecyclingBins() {
    const specs = [
      {
        id: 'bin-paper',
        z: -2.85,
        color: 0x2563eb,
        label: '♻️ 藍廢紙回收箱',
        speech: '藍廢紙！用完嘅紙張放喺呢度回收！',
      },
      {
        id: 'bin-cans',
        z: -2.0,
        color: 0xeab308,
        label: '♻️ 黃鋁罐回收箱',
        speech: '黃鋁罐！汽水罐洗乾淨放呢度！',
      },
      {
        id: 'bin-plastic',
        z: -1.15,
        color: 0x92400e,
        label: '♻️ 啡膠樽回收箱',
        speech: '啡膠樽！膠樽記得倒清啲水先回收呀！',
      },
    ];

    for (const sp of specs) {
      const pos = new THREE.Vector3(1.0, 0, sp.z);
      const binGroup = new THREE.Group();
      binGroup.position.copy(pos);

      const mat = new THREE.MeshStandardMaterial({ color: sp.color, roughness: 0.45 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.78, 0.55), mat);
      body.position.y = 0.39;
      binGroup.add(body);

      const lidPivot = new THREE.Group();
      lidPivot.position.set(0.26, 0.79, 0);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.58), mat);
      lid.position.set(-0.26, 0.04, 0);
      lidPivot.add(lid);
      binGroup.add(lidPivot);
      this.gfGroup.add(binGroup);

      const binRec = { lidPivot, openTimer: 0 };
      this.bins.push(binRec);

      this._registerInteractable({
        id: sp.id,
        propType: 'recycling_bins',
        title: '香港三色環保回收箱',
        floor: 'GF',
        pos,
        label: sp.label,
        hitSize: [0.85, 1.2, 0.8],
        hitOffsetY: 0.6,
        indicatorColor: sp.color,
        onTrigger: () => {
          binRec.openTimer = 1.4;
          this._markDiscovered('recycling_bins', '香港三色環保回收箱');
          if (!this.isMutedFn()) playBinDonk();
          this.voice?.speak(sp.speech, 'narrator');
        },
      });
    }
  }

  // ==========================================================================
  // 6. 🔔 School PA Bell Control Box (G/F South Main Gate Wall: X -1.8, Z 33.8)
  // ==========================================================================
  _buildPABellBox() {
    const pos = new THREE.Vector3(-1.8, 0, 33.8);
    const g = new THREE.Group();
    g.position.copy(pos);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 1.5, 10),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.3 })
    );
    pole.position.y = 0.75;
    g.add(pole);

    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.52, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.55, roughness: 0.3 })
    );
    box.position.y = 1.25;
    g.add(box);

    this.paLedMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 0.65,
    });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), this.paLedMat);
    led.position.set(0, 1.26, 0.12);
    g.add(led);

    this.paHorn = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.28, 12),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
    );
    this.paHorn.rotation.x = Math.PI / 2;
    this.paHorn.position.set(0, 1.68, 0.12);
    g.add(this.paHorn);

    this.gfGroup.add(g);

    this._registerInteractable({
      id: 'pa-bell-box',
      propType: 'pa_bell_box',
      title: '校園廣播鐘聲控制盒',
      floor: 'GF',
      pos,
      label: '🔔 按掣響鐘廣播',
      hitSize: [1.0, 1.9, 1.0],
      hitOffsetY: 1.0,
      indicatorColor: 0x22c55e,
      onTrigger: () => {
        this.paTimer = 3.2;
        this._markDiscovered('pa_bell_box', '校園廣播鐘聲控制盒');
        if (!this.isMutedFn()) playFourNoteBell();
        const msg = PA_ANNOUNCEMENTS[Math.floor(Math.random() * PA_ANNOUNCEMENTS.length)];
        setTimeout(() => {
          this.voice?.speak(msg, 'narrator');
        }, 950);
      },
    });
  }

  // ==========================================================================
  // 7. 🏁 Track Starting Lights & Flags (G/F SE Track Start: X 20.2, Z 24.5)
  // ==========================================================================
  _buildTrackStarter() {
    const pos = new THREE.Vector3(20.2, 0, 24.5);
    const g = new THREE.Group();
    g.position.copy(pos);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 2.2, 10),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.5 })
    );
    pole.position.y = 1.1;
    g.add(pole);

    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.74, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
    );
    housing.position.y = 1.85;
    g.add(housing);

    this.starterLights = {
      red: new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.1 }),
      yellow: new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xfacc15, emissiveIntensity: 0.1 }),
      green: new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.1 }),
    };

    const makeLamp = (mat, y) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), mat);
      m.position.set(0, y, 0.11);
      g.add(m);
    };
    makeLamp(this.starterLights.red, 2.08);
    makeLamp(this.starterLights.yellow, 1.85);
    makeLamp(this.starterLights.green, 1.62);

    // Pair of waving triangular flags
    this.starterFlags = [];
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.22, 1.9, 0);
      const flag = new THREE.Mesh(
        new THREE.ConeGeometry(0.14, 0.42, 4),
        new THREE.MeshStandardMaterial({ color: side === -1 ? 0xef4444 : 0x3b82f6, roughness: 0.5 })
      );
      flag.rotation.z = -side * (Math.PI / 2);
      flag.position.x = side * 0.22;
      pivot.add(flag);
      g.add(pivot);
      this.starterFlags.push(pivot);
    }

    this.gfGroup.add(g);

    this._registerInteractable({
      id: 'track-starter',
      propType: 'track_starter',
      title: '跑道起跑發令器',
      floor: 'GF',
      pos,
      label: '🏁 按掣起跑計時',
      hitSize: [1.1, 2.3, 1.1],
      hitOffsetY: 1.1,
      indicatorColor: 0xef4444,
      onTrigger: () => {
        if (this.starter.phase !== 'IDLE') return;
        this._markDiscovered('track_starter', '跑道起跑發令器');
        this.starter.phase = 'RED';
        this.starter.timer = 1.1;
        this.starterLights.red.emissiveIntensity = 1.9;
        this.starterLights.yellow.emissiveIntensity = 0.1;
        this.starterLights.green.emissiveIntensity = 0.1;
        this.voice?.speak('各就各位！', 'narrator');
      },
    });
  }

  // ==========================================================================
  // 8. 🌻 Music-Box Dancing Sunflower Planter (G/F Main Plaza: X -16.8, Z 35.8)
  // ==========================================================================
  _buildDancingFlowers() {
    const pos = new THREE.Vector3(-16.8, 0, 35.8);
    this.flowersPos = pos;
    const g = new THREE.Group();
    g.position.copy(pos);

    const box = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.48, 1.1),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.75 })
    );
    box.position.y = 0.24;
    g.add(box);

    const soil = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.08, 0.92),
      new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 })
    );
    soil.position.y = 0.48;
    g.add(soil);

    const stemMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.7 });
    const centerMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
    const petalColors = [0xfacc15, 0xfb923c, 0xf472b6, 0xfde047];

    for (let i = 0; i < 4; i++) {
      const fx = -0.82 + i * 0.55;
      const pivot = new THREE.Group();
      pivot.position.set(fx, 0.5, 0);

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.65, 8), stemMat);
      stem.position.y = 0.32;
      pivot.add(stem);

      const head = new THREE.Group();
      head.position.set(0, 0.68, 0);
      head.add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), centerMat));

      const pMat = new THREE.MeshStandardMaterial({ color: petalColors[i], roughness: 0.45 });
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * Math.PI * 2;
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), pMat);
        petal.position.set(Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0.02);
        head.add(petal);
      }
      pivot.add(head);
      g.add(pivot);
      this.flowerHeads.push({ pivot, head, phase: i * 0.9 });
    }

    // 4 Floating ♪ ♫ music note sprites
    for (let i = 0; i < 4; i++) {
      const sp = createMusicNoteSprite(i % 2 === 0 ? '♪' : '♫');
      this.gfGroup.add(sp);
      this.noteSprites.push({ sp, offset: i * 0.55 });
    }

    this.gfGroup.add(g);

    this._registerInteractable({
      id: 'dancing-flowers',
      propType: 'dancing_flowers',
      title: '音樂盒跳舞花槽',
      floor: 'GF',
      pos,
      label: '🌻 播放花槽音樂盒',
      hitSize: [2.5, 1.5, 1.3],
      hitOffsetY: 0.75,
      indicatorColor: 0xfacc15,
      onTrigger: () => {
        this.flowersTimer = 3.2;
        this._markDiscovered('dancing_flowers', '音樂盒跳舞花槽');
        if (!this.isMutedFn()) playMusicBoxMelody();
      },
    });
  }

  // ==========================================================================
  // DUAL TRIGGER: Direct Tap (<= 8m) & Proximity Interact Button (<= 2.5m)
  // ==========================================================================
  handleDirectTap(raycaster, playerPos) {
    const hits = raycaster.intersectObjects(this.hitMeshes, false);
    for (const h of hits) {
      const entry = h.object?.userData?.propEntry;
      if (!entry) continue;
      // Only allow tapping visible floor props
      const parentVisible = entry.floor === '1F' ? this.f1Group.visible : this.gfGroup.visible;
      if (!parentVisible) continue;
      if (Math.abs(playerPos.y - entry.pos.y) > 2.2) continue;
      if (Math.hypot(playerPos.x - entry.pos.x, playerPos.z - entry.pos.z) <= 8.0) {
        entry.onTrigger();
        return true;
      }
    }
    return false;
  }

  getInteractCandidate(playerPos) {
    let best = null;
    let bestDist = 2.5;
    for (const entry of this.interactables) {
      const parentVisible = entry.floor === '1F' ? this.f1Group.visible : this.gfGroup.visible;
      if (!parentVisible) continue;
      if (Math.abs(playerPos.y - entry.pos.y) > 1.6) continue;
      const d = Math.hypot(playerPos.x - entry.pos.x, playerPos.z - entry.pos.z);
      if (d < bestDist) {
        bestDist = d;
        best = entry;
      }
    }
    if (!best) return null;
    return {
      id: best.id,
      dist: bestDist,
      label: best.label,
      onInteract: best.onTrigger,
    };
  }

  // ==========================================================================
  // PER-FRAME ANIMATIONS & STEP-ON RAINBOW TILE DETECTION
  // ==========================================================================
  update(dt, elapsed, playerPos) {
    // 1. Show subtle ground indicator rings only within 12m
    for (const entry of this.interactables) {
      if (!entry.indicator) continue;
      const sameFloor = Math.abs(playerPos.y - entry.pos.y) <= 2.2;
      const near = sameFloor && Math.hypot(playerPos.x - entry.pos.x, playerPos.z - entry.pos.z) <= 12.0;
      entry.indicator.visible = near;
      if (near) {
        const s = 1 + Math.sin(elapsed * 4.2 + entry.pos.x) * 0.1;
        entry.indicator.scale.set(s, s, 1);
      }
    }

    // 2. Rainbow Musical Floor Tiles (step-on detection + bounce + auto-play sequence)
    let steppedIdx = -1;
    if (playerPos.y < 0.8 && Math.abs(playerPos.z - -22.2) < 0.72) {
      for (const t of this.tiles) {
        if (Math.abs(playerPos.x - t.x) < 0.48) {
          steppedIdx = t.idx;
          break;
        }
      }
    }
    if (steppedIdx !== -1 && steppedIdx !== this._lastSteppedTileIdx) {
      this._triggerTile(steppedIdx);
    }
    this._lastSteppedTileIdx = steppedIdx;

    if (this.autoPlay.active) {
      this.autoPlay.timer -= dt;
      if (this.autoPlay.timer <= 0) {
        const song = AUTO_SONGS[this.autoPlay.songIdx];
        if (this.autoPlay.noteIdx < song.length) {
          this._triggerTile(song[this.autoPlay.noteIdx]);
          this.autoPlay.noteIdx += 1;
          this.autoPlay.timer = 0.34;
        } else {
          this.autoPlay.active = false;
        }
      }
    }

    for (const t of this.tiles) {
      if (t.bounceTimer > 0) {
        t.bounceTimer = Math.max(0, t.bounceTimer - dt);
        const k = t.bounceTimer / 0.35;
        t.mesh.position.y = 0.05 - Math.sin(k * Math.PI) * 0.04;
        t.mat.emissiveIntensity = 0.15 + k * 1.4;
      } else {
        t.mesh.position.y = 0.05;
        t.mat.emissiveIntensity = 0.15;
      }
    }

    // 3. Magic Globes spin
    for (const g of this.globes) {
      if (g.spinTimer > 0) {
        g.spinTimer = Math.max(0, g.spinTimer - dt);
        g.sphereGroup.rotation.y += dt * (4.0 + g.spinTimer * 6.5);
      } else {
        g.sphereGroup.rotation.y += dt * 0.35;
      }
    }

    // 4. Water Fountain arcing droplet stream
    if (this.fountainTimer > 0) {
      this.fountainTimer = Math.max(0, this.fountainTimer - dt);
      if (Math.random() < dt * 28) {
        this._spawnParticle(
          this.fountainPos.x - 0.14,
          1.06,
          this.fountainPos.z,
          -0.9 - Math.random() * 0.3,
          1.35 + Math.random() * 0.25,
          (Math.random() - 0.5) * 0.25,
          0x7dd3fc,
          0.55,
          6.8
        );
      }
    }

    // 5. Hero Trophy lift & 360° spin
    if (this.trophySpinTimer > 0 && this.heroTrophy) {
      this.trophySpinTimer = Math.max(0, this.trophySpinTimer - dt);
      const p = 1 - this.trophySpinTimer / 2.4;
      this.heroTrophy.position.y = 1.55 + Math.sin(p * Math.PI) * 0.65;
      this.heroTrophy.rotation.y = p * Math.PI * 4;
    } else if (this.heroTrophy) {
      this.heroTrophy.position.y = 1.55;
      this.heroTrophy.rotation.y += dt * 0.4;
    }

    // 6. Recycling Bin Lids smooth open/close
    for (const b of this.bins) {
      if (b.openTimer > 0) {
        b.openTimer = Math.max(0, b.openTimer - dt);
        const angle = Math.sin((b.openTimer / 1.4) * Math.PI) * 1.15;
        b.lidPivot.rotation.z = -angle;
      } else {
        b.lidPivot.rotation.z = 0;
      }
    }

    // 7. PA Bell Box flashing LED & vibrating horn
    if (this.paTimer > 0) {
      this.paTimer = Math.max(0, this.paTimer - dt);
      this.paLedMat.emissiveIntensity = Math.sin(elapsed * 18) > 0 ? 2.0 : 0.2;
      const sc = 1 + Math.sin(elapsed * 26) * 0.12;
      this.paHorn.scale.set(sc, sc, sc);
    } else {
      this.paLedMat.emissiveIntensity = 0.65;
      this.paHorn.scale.set(1, 1, 1);
    }

    // 8. Track Starting Lights (Red -> Yellow -> Green + Whistle + 8s Sprint Bar)
    if (this.starter.phase !== 'IDLE') {
      this.starter.timer -= dt;
      if (this.starter.phase === 'RED' && this.starter.timer <= 0) {
        this.starter.phase = 'YELLOW';
        this.starter.timer = 1.1;
        this.starterLights.red.emissiveIntensity = 0.1;
        this.starterLights.yellow.emissiveIntensity = 1.9;
        this.voice?.speak('預備！', 'narrator');
      } else if (this.starter.phase === 'YELLOW' && this.starter.timer <= 0) {
        this.starter.phase = 'GREEN';
        this.starter.timer = 2.0;
        this.starter.sprintTimer = 8.0;
        this.starterLights.yellow.emissiveIntensity = 0.1;
        this.starterLights.green.emissiveIntensity = 2.0;
        if (!this.isMutedFn()) playRefereeWhistle();
        this.sprintBarEl?.classList.remove('hidden');
      } else if (this.starter.phase === 'GREEN') {
        const wave = Math.sin(elapsed * 22) * 0.45;
        this.starterFlags[0].rotation.z = wave;
        this.starterFlags[1].rotation.z = -wave;
        if (this.starter.timer <= 0) {
          this.starter.phase = 'IDLE';
          this.starterLights.green.emissiveIntensity = 0.1;
          this.starterFlags[0].rotation.z = 0;
          this.starterFlags[1].rotation.z = 0;
        }
      }
    }

    if (this.starter.sprintTimer > 0) {
      this.starter.sprintTimer = Math.max(0, this.starter.sprintTimer - dt);
      if (this.sprintTextEl) {
        this.sprintTextEl.textContent = `🏁 跑道衝刺計時：${this.starter.sprintTimer.toFixed(1)} 秒`;
      }
      if (this.starter.sprintTimer <= 0) {
        this.sprintBarEl?.classList.add('hidden');
      }
    }

    // 9. Dancing Sunflowers & Floating ♪ ♫ Note Sprites
    if (this.flowersTimer > 0) {
      this.flowersTimer = Math.max(0, this.flowersTimer - dt);
      const t = 3.2 - this.flowersTimer;
      for (const f of this.flowerHeads) {
        f.pivot.rotation.z = Math.sin(elapsed * 9.5 + f.phase) * 0.24;
        const bloom = 1 + Math.sin(elapsed * 8.0 + f.phase) * 0.12;
        f.head.scale.setScalar(bloom);
      }
      for (const n of this.noteSprites) {
        const localT = (t + n.offset) % 1.4;
        n.sp.visible = true;
        n.sp.position.set(
          this.flowersPos.x - 0.8 + n.offset * 0.85 + Math.sin(localT * 5) * 0.15,
          1.25 + localT * 0.95,
          this.flowersPos.z
        );
        n.sp.material.opacity = Math.max(0, 1 - localT / 1.4);
      }
    } else {
      for (const f of this.flowerHeads) {
        f.pivot.rotation.z *= 0.88;
        f.head.scale.setScalar(1);
      }
      for (const n of this.noteSprites) {
        n.sp.visible = false;
      }
    }

    // 10. Update Shared 24-Particle Pool
    for (const p of this.particlePool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.material.opacity = Math.max(0, p.life / p.maxLife);
    }
  }
}
