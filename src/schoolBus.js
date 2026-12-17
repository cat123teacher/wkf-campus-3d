import * as THREE from 'three';

/**
 * Phase 4: Hong Kong Yellow Nanny School Bus (香港黃色保母校巴)
 * - Ultra-lightweight procedural geometry (castShadow = false)
 * - Follows exact asphalt centerline along NW/West entry -> Roundabout (rCX=-32, rCZ=1, R=13.4m)
 *   -> stops 7s at East Covered Drop-Off Area (-18.6, 1.0) with flashing hazard lights + gentle Web Audio "beep-beep"
 * - Active during MORNING & DISMISSAL; cleanly hidden during CLASS & RECESS
 * - Includes lightweight player collision push-out so protagonist never clips through the bus
 */

let _busAudioCtx = null;
function playGentleDoubleHonk() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!_busAudioCtx) _busAudioCtx = new AudioCtx();
    if (_busAudioCtx.state === 'suspended') _busAudioCtx.resume().catch(() => {});
    const ctx = _busAudioCtx;
    const now = ctx.currentTime;

    [0, 0.24].forEach((offset) => {
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const gain = ctx.createGain();
      oscA.type = 'triangle';
      oscB.type = 'sine';
      oscA.frequency.setValueAtTime(440, now + offset);
      oscB.frequency.setValueAtTime(554.37, now + offset); // Soft major third horn chord
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.09, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
      oscA.connect(gain);
      oscB.connect(gain);
      gain.connect(ctx.destination);
      oscA.start(now + offset);
      oscB.start(now + offset);
      oscA.stop(now + offset + 0.18);
      oscB.stop(now + offset + 0.18);
    });
  } catch {
    // Ignore audio errors on restricted mobile browsers
  }
}

function createSchoolBusSignTex() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SCHOOL BUS', 128, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CampusSchoolBus {
  constructor({ gfGroup, playerController }) {
    this.gfGroup = gfGroup;
    this.player = playerController;

    this.active = false;
    this.progress = 0; // 0..1 along closed road spline
    this.speed = 0.042; // Normalized spline units/sec (~6.5 m/s)
    this.stopTimer = 0;
    this.stoppedOnceThisLap = false;
    this.wheels = [];
    this.hazardMats = [];

    this._buildRoute();
    this._buildBusMesh();
  }

  _buildRoute() {
    // Exact centerline of NW/West entry & Roundabout (center X=-32, Z=1, outer lane R=13.3m)
    const rCX = -32.0;
    const rCZ = 1.0;
    const R = 13.3;
    const pts = [];

    // Approach from West perimeter entry road into Roundabout North arc
    pts.push(new THREE.Vector3(-53.5, 0.08, -1.0));
    pts.push(new THREE.Vector3(-45.2, 0.08, -2.8));

    // Clockwise around Roundabout (angles from ~195 deg -> 270 deg -> 0 deg [East Drop-Off] -> 90 deg -> 165 deg)
    const anglesDeg = [205, 235, 270, 305, 335, 0, 30, 65, 100, 135, 165];
    for (const deg of anglesDeg) {
      const rad = (deg * Math.PI) / 180;
      pts.push(new THREE.Vector3(rCX + Math.cos(rad) * R, 0.08, rCZ + Math.sin(rad) * R));
    }

    // Exit West onto perimeter road and loop smoothly
    pts.push(new THREE.Vector3(-46.5, 0.08, 3.6));
    pts.push(new THREE.Vector3(-53.5, 0.08, 2.8));

    this.route = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.35);
    this.dropOffPos = new THREE.Vector3(rCX + R, 0.08, rCZ); // (-18.7, 0.08, 1.0) right beside Covered Drop-Off
  }

  _buildBusMesh() {
    const bus = new THREE.Group();

    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.15 });
    const blackTrimMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.15, metalness: 0.55 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.6 });
    const headLightMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfef08a,
      emissiveIntensity: 0.9,
    });

    // Main yellow body (Length 6.4m along +Z forward, Width 2.15m, Height 2.3m)
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.05, 6.2), yellowMat);
    body.position.set(0, 1.48, 0);
    bus.add(body);

    // Classic HK school bus black waist stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.19, 0.22, 6.24), blackTrimMat);
    stripe.position.set(0, 1.28, 0);
    bus.add(stripe);

    // Front & side dark tinted windows
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.86, 0.08), glassMat);
    windshield.position.set(0, 1.88, 3.09);
    bus.add(windshield);

    const sideWinL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.78, 4.9), glassMat);
    sideWinL.position.set(1.07, 1.88, -0.15);
    bus.add(sideWinL);

    const sideWinR = sideWinL.clone();
    sideWinR.position.x = -1.07;
    bus.add(sideWinR);

    // Roof "SCHOOL BUS" illuminated sign
    const signTex = createSchoolBusSignTex();
    const signBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 0.32, 0.16),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    signBox.position.set(0, 2.66, 2.35);
    bus.add(signBox);

    // Headlights & flashing amber hazard lights
    for (const sx of [-0.72, 0.72]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.08), headLightMat);
      hl.position.set(sx, 0.88, 3.11);
      bus.add(hl);

      const hazMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.15,
      });
      this.hazardMats.push(hazMat);

      const hazF = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.08), hazMat);
      hazF.position.set(sx * 1.12, 1.06, 3.11);
      bus.add(hazF);

      const hazR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.08), hazMat);
      hazR.position.set(sx * 1.12, 1.06, -3.11);
      bus.add(hazR);
    }

    // 4 Rotating Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.3, 10);
    rimGeo.rotateZ(Math.PI / 2);

    for (const [wx, wz] of [
      [-1.02, 1.95],
      [1.02, 1.95],
      [-1.02, -1.95],
      [1.02, -1.95],
    ]) {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, 0.42, wz);
      wGroup.add(new THREE.Mesh(wheelGeo, tireMat));
      wGroup.add(new THREE.Mesh(rimGeo, rimMat));
      bus.add(wGroup);
      this.wheels.push(wGroup);
    }

    bus.visible = false;
    this.busGroup = bus;
    this.gfGroup.add(bus);
  }

  setSchedulePeriod(periodId) {
    const shouldRun = periodId === 'MORNING' || periodId === 'DISMISSAL';
    this.active = shouldRun;
    this.busGroup.visible = shouldRun;
    if (shouldRun) {
      this.progress = 0.22; // Start approaching roundabout so user sees it quickly!
      this.stopTimer = 0;
      this.stoppedOnceThisLap = false;
    }
  }

  update(dt, elapsed) {
    if (!this.active || !this.busGroup.visible) return;

    let movingSpeed = 0;
    const pos = this.route.getPointAt(this.progress);
    const distToDropOff = pos.distanceTo(this.dropOffPos);

    if (this.stopTimer > 0) {
      this.stopTimer -= dt;
      // Flash hazard lights while stopped at Covered Drop-Off Area
      const blink = Math.sin(elapsed * 10.0) > 0 ? 1.8 : 0.1;
      for (const m of this.hazardMats) m.emissiveIntensity = blink;
    } else {
      for (const m of this.hazardMats) m.emissiveIntensity = 0.15;

      // Gently slow down approaching drop-off spot and pause for 7 seconds
      if (!this.stoppedOnceThisLap && distToDropOff < 1.35) {
        this.stoppedOnceThisLap = true;
        this.stopTimer = 7.0;
        const pPos = this.player.playerGroup.position;
        if (pPos.distanceTo(pos) <= 25.0) {
          playGentleDoubleHonk();
        }
      } else {
        const slowFactor = !this.stoppedOnceThisLap && distToDropOff < 7.5 ? 0.45 : 1.0;
        const step = this.speed * slowFactor * dt;
        this.progress = (this.progress + step) % 1;
        if (this.progress < 0.15) this.stoppedOnceThisLap = false;
        movingSpeed = slowFactor * 6.5;
      }
    }

    // Position & orient bus smoothly along tangent
    const curPos = this.route.getPointAt(this.progress);
    const lookAhead = this.route.getPointAt((this.progress + 0.015) % 1);
    this.busGroup.position.copy(curPos);
    this.busGroup.lookAt(lookAhead.x, curPos.y, lookAhead.z);

    // Spin wheels proportionally to speed
    if (movingSpeed > 0.01) {
      for (const w of this.wheels) {
        w.rotation.x += (movingSpeed / 0.42) * dt;
      }
    }

    // Lightweight player collision push-out (prevent clipping into bus body on G/F)
    const pp = this.player.playerGroup.position;
    if (pp.y < 2.2) {
      const dx = pp.x - curPos.x;
      const dz = pp.z - curPos.z;
      const dist = Math.hypot(dx, dz);
      const safeRadius = 3.15;
      if (dist > 0.001 && dist < safeRadius) {
        pp.x = curPos.x + (dx / dist) * safeRadius;
        pp.z = curPos.z + (dz / dist) * safeRadius;
      }
    }
  }
}
