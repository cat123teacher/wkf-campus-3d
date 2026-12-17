import * as THREE from 'three';
import { CAMPUS_DIMS } from './campusConfig.js';

/**
 * Rideable Central Spine Elevators L1 / L2 (G/F <-> 1/F)
 * - Located at X = 1.44, Z = 5.0 facing West (-X) into the Central Covered Corridor
 * - Lightweight procedural sliding stainless-steel doors (castShadow = false)
 * - Web Audio crisp "ding" chime (wrapped in try...catch)
 * - Smooth open -> walk in -> close -> floor transition -> open -> step out sequence
 */

let _elevAudioCtx = null;
function playElevatorDing(isArrival = false) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!_elevAudioCtx) _elevAudioCtx = new AudioCtx();
    if (_elevAudioCtx.state === 'suspended') _elevAudioCtx.resume().catch(() => {});
    const ctx = _elevAudioCtx;
    const now = ctx.currentTime;

    const notes = isArrival ? [1046.5, 1318.5] : [880.0]; // C6->E6 on arrival, A5 on call
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.14 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.58);
    });
  } catch {
    // Ignore audio errors on restricted mobile browsers
  }
}

function createFloorBadgeTexture(text) {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 56;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 160, 56);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, 154, 50);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 80, 29);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CampusElevatorSystem {
  constructor({ gfGroup, f1Group, playerController, gameState, onEnsureFloorVisible }) {
    this.gfGroup = gfGroup;
    this.f1Group = f1Group;
    this.player = playerController;
    this.gameState = gameState;
    this.onEnsureFloorVisible = onEnsureFloorVisible;

    this.doorX = 1.42;
    this.doorZ = 5.0;
    this.outsideX = -0.35; // Safe walkable spot in Central Spine Corridor (clear of X >= 1.5 wall)
    this.cabX = 2.05; // Inside elevator cab

    this.floors = {
      GF: { y: CAMPUS_DIMS.gfY, leftDoor: null, rightDoor: null, btnLight: null },
      '1F': { y: CAMPUS_DIMS.f1Y, leftDoor: null, rightDoor: null, btnLight: null },
    };

    // Active ride animation state machine
    this.riding = false;
    this.phase = null; // 'OPEN_SRC' | 'ENTER' | 'CLOSE_SRC' | 'TRAVEL' | 'OPEN_DST' | 'EXIT' | 'CLOSE_DST'
    this.phaseTimer = 0;
    this.srcFloor = 'GF';
    this.dstFloor = '1F';
    this.startPos = new THREE.Vector3();

    this._buildElevatorPortals();
  }

  _buildElevatorPortals() {
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.28,
      metalness: 0.72,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.4,
      metalness: 0.6,
    });
    const cabBackMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.55,
      metalness: 0.2,
    });
    const matZoneMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
    });

    for (const key of ['GF', '1F']) {
      const parent = key === 'GF' ? this.gfGroup : this.f1Group;
      const baseY = this.floors[key].y;
      const group = new THREE.Group();
      group.position.set(this.doorX, baseY, this.doorZ);

      // Dark cab recess behind sliding doors (visible when doors slide open)
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.35, 2.1), cabBackMat);
      cab.position.set(0.76, 1.2, 0);
      group.add(cab);

      // Top & side metallic frames
      const topFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 2.3), frameMat);
      topFrame.position.set(-0.02, 2.48, 0);
      group.add(topFrame);

      // Sliding Left & Right Door Panels (Z = -0.49 and +0.49 when closed; slide +/- 0.72m when open)
      const doorGeo = new THREE.BoxGeometry(0.08, 2.34, 0.96);
      const leftDoor = new THREE.Mesh(doorGeo, steelMat);
      leftDoor.position.set(-0.04, 1.18, -0.49);
      group.add(leftDoor);

      const rightDoor = new THREE.Mesh(doorGeo, steelMat);
      rightDoor.position.set(-0.04, 1.18, 0.49);
      group.add(rightDoor);

      // Digital Floor Display above doorway
      const dispTex = createFloorBadgeTexture(key === 'GF' ? 'L1 · G/F' : 'L1 · 1/F');
      const disp = new THREE.Mesh(
        new THREE.PlaneGeometry(0.95, 0.34),
        new THREE.MeshBasicMaterial({ map: dispTex })
      );
      disp.position.set(-0.11, 2.75, 0);
      disp.rotation.y = -Math.PI / 2;
      group.add(disp);

      // Call button panel beside door
      const btnMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
        roughness: 0.3,
      });
      const btn = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.14), btnMat);
      btn.position.set(-0.06, 1.18, 1.32);
      group.add(btn);

      // Subtle glowing interactive floor mat right in front of doors
      const mat = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.2), matZoneMat);
      mat.rotation.x = -Math.PI / 2;
      mat.position.set(-1.15, 0.03, 0);
      group.add(mat);

      parent.add(group);
      this.floors[key].leftDoor = leftDoor;
      this.floors[key].rightDoor = rightDoor;
      this.floors[key].btnLight = btnMat;
    }
  }

  _setDoorsOpen(floorKey, ratio) {
    const f = this.floors[floorKey];
    if (!f || !f.leftDoor || !f.rightDoor) return;
    const t = THREE.MathUtils.clamp(ratio, 0, 1);
    f.leftDoor.position.z = -0.49 - t * 0.78;
    f.rightDoor.position.z = 0.49 + t * 0.78;
  }

  /**
   * Returns interact prompt object if player is within 2.5m of G/F or 1/F lift doors.
   */
  getInteractCandidate(playerPos) {
    if (this.riding) return null;
    const on1F = playerPos.y >= 2.6;
    const floorKey = on1F ? '1F' : 'GF';
    const targetY = this.floors[floorKey].y;
    if (Math.abs(playerPos.y - targetY) > 1.2) return null;

    const dx = playerPos.x - (this.doorX - 1.0);
    const dz = playerPos.z - this.doorZ;
    const dist = Math.hypot(dx, dz);
    if (dist > 2.5) return null;

    return {
      id: 'elevator',
      dist,
      label: on1F ? '🛗 按掣落 G/F' : '🛗 按掣上 1/F',
      onInteract: () => this.ride(on1F ? 'GF' : '1F'),
    };
  }

  ride(targetFloor) {
    if (this.riding) return;
    const curY = this.player.playerGroup.position.y;
    this.srcFloor = curY >= 2.6 ? '1F' : 'GF';
    this.dstFloor = targetFloor;
    if (this.srcFloor === this.dstFloor) return;

    this.riding = true;
    this.phase = 'OPEN_SRC';
    this.phaseTimer = 0;
    this.startPos.copy(this.player.playerGroup.position);

    this.player.clearWaypoints();
    this.player.standUp?.();
    this.player.setControlLocked(true);

    const srcBtn = this.floors[this.srcFloor].btnLight;
    if (srcBtn) srcBtn.emissiveIntensity = 1.6;
    playElevatorDing(false);
  }

  update(dt) {
    if (!this.riding) return;
    this.phaseTimer += dt;
    const p = this.player.playerGroup.position;
    const srcY = this.floors[this.srcFloor].y;
    const dstY = this.floors[this.dstFloor].y;

    if (this.phase === 'OPEN_SRC') {
      const t = Math.min(1, this.phaseTimer / 0.55);
      this._setDoorsOpen(this.srcFloor, t);
      if (t >= 1) {
        this.phase = 'ENTER';
        this.phaseTimer = 0;
        this.startPos.copy(p);
      }
    } else if (this.phase === 'ENTER') {
      const t = Math.min(1, this.phaseTimer / 0.65);
      const ease = t * (2 - t);
      p.x = THREE.MathUtils.lerp(this.startPos.x, this.cabX, ease);
      p.z = THREE.MathUtils.lerp(this.startPos.z, this.doorZ, ease);
      p.y = srcY;
      this.player.facingYaw = Math.PI / 2; // Facing East into cab
      if (t >= 1) {
        this.phase = 'CLOSE_SRC';
        this.phaseTimer = 0;
      }
    } else if (this.phase === 'CLOSE_SRC') {
      const t = Math.min(1, this.phaseTimer / 0.5);
      this._setDoorsOpen(this.srcFloor, 1 - t);
      this.player.facingYaw = -Math.PI / 2; // Turn around facing West toward doors
      if (t >= 1) {
        const srcBtn = this.floors[this.srcFloor].btnLight;
        if (srcBtn) srcBtn.emissiveIntensity = 0.45;
        this.phase = 'TRAVEL';
        this.phaseTimer = 0;
        // Ensure destination floor is visible before arriving
        if (this.onEnsureFloorVisible) this.onEnsureFloorVisible(this.dstFloor);
      }
    } else if (this.phase === 'TRAVEL') {
      const t = Math.min(1, this.phaseTimer / 0.85);
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      p.y = THREE.MathUtils.lerp(srcY, dstY, ease);
      if (t >= 1) {
        p.y = dstY;
        playElevatorDing(true);
        this.phase = 'OPEN_DST';
        this.phaseTimer = 0;
      }
    } else if (this.phase === 'OPEN_DST') {
      const t = Math.min(1, this.phaseTimer / 0.55);
      this._setDoorsOpen(this.dstFloor, t);
      if (t >= 1) {
        this.phase = 'EXIT';
        this.phaseTimer = 0;
      }
    } else if (this.phase === 'EXIT') {
      const t = Math.min(1, this.phaseTimer / 0.65);
      const ease = t * (2 - t);
      p.x = THREE.MathUtils.lerp(this.cabX, this.outsideX, ease);
      p.z = this.doorZ;
      p.y = dstY;
      this.player.facingYaw = -Math.PI / 2;
      if (t >= 1) {
        this.phase = 'CLOSE_DST';
        this.phaseTimer = 0;
        // Unlock control immediately as player is safely outside in the corridor
        this.player.setControlLocked(false);
        this.gameState?.collectStamp(`elevator_${this.dstFloor}`);
      }
    } else if (this.phase === 'CLOSE_DST') {
      const t = Math.min(1, this.phaseTimer / 0.55);
      this._setDoorsOpen(this.dstFloor, 1 - t);
      if (t >= 1) {
        this.riding = false;
        this.phase = null;
      }
    }
  }
}
