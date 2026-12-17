import * as THREE from 'three';
import { isMobileDevice } from './scene.js';

/**
 * Realistic Hong Kong Primary School Road Traffic, Private Car Drop-Off & School Bus Fleet (src/trafficSystem.js)
 * - Fleet: Hong Kong Yellow School Buses + White 7-seat MPV + Classic HK Red Taxi + Silver Sedan + Mint Hatchback + Navy SUV
 * - Shared wheel geometry, castShadow = false, brake lights + flashing amber hazard lights
 * - Smart anti-tailgating spacing along NW/West Entry -> Roundabout -> Covered Drop-Off -> Exit loop
 * - Schedule-aware: Busy drop-off/pick-up in MORNING & DISMISSAL; relaxed passing traffic in CLASS / RECESS / ASSEMBLY
 * - Traffic Warden with red "STOP 停" paddle beside Covered Drop-Off zebra crossing
 */

let _trafficAudioCtx = null;
function playSoftDoubleHonk() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!_trafficAudioCtx) _trafficAudioCtx = new AudioCtx();
    if (_trafficAudioCtx.state === 'suspended') return;
    const ctx = _trafficAudioCtx;
    const now = ctx.currentTime;
    [0, 0.22].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(466, now + offset);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.075, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.16);
    });
  } catch {
    // ignore
  }
}

function createSignTex(text, bgColor, fgColor, border = '#111827') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = border;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = fgColor;
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStopPaddleTex() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('STOP', 64, 50);
  ctx.font = 'bold 28px "Noto Sans TC", sans-serif';
  ctx.fillText('停', 64, 84);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const VEHICLE_SPECS = [
  { id: 'bus-1', type: 'bus', color: 0xfacc15, roof: 0xfacc15, len: 6.1, w: 2.15, h: 2.1, label: 'SCHOOL BUS' },
  { id: 'taxi-hk', type: 'taxi', color: 0xc81e1e, roof: 0xdbeafe, len: 4.3, w: 1.78, h: 1.38, label: 'TAXI' },
  { id: 'mpv-white', type: 'car', color: 0xf8fafc, roof: 0xf1f5f9, len: 4.65, w: 1.84, h: 1.65 },
  { id: 'sedan-silver', type: 'car', color: 0xcbd5e1, roof: 0xe2e8f0, len: 4.35, w: 1.78, h: 1.36 },
  { id: 'bus-2', type: 'bus', color: 0xfacc15, roof: 0xfacc15, len: 6.1, w: 2.15, h: 2.1, label: 'SCHOOL BUS' },
  { id: 'hatch-mint', type: 'car', color: 0x86efac, roof: 0xbbf7d0, len: 3.9, w: 1.72, h: 1.42 },
  { id: 'suv-navy', type: 'car', color: 0x1e3a8a, roof: 0x1e40af, len: 4.6, w: 1.86, h: 1.62 },
];

export class CampusTrafficSystem {
  constructor({ gfGroup, playerController, npcManager, isMutedFn }) {
    this.gfGroup = gfGroup;
    this.player = playerController;
    this.npcManager = npcManager;
    this.isMutedFn = isMutedFn || (() => false);
    this.isMobile = isMobileDevice();

    this.periodId = 'RECESS';
    this.vehicles = [];

    this._buildRoute();
    this._buildSharedGeos();
    this._buildFleet();
    this._buildTrafficWarden();
  }

  _buildRoute() {
    const rCX = -32.0;
    const rCZ = 1.0;
    const R = 13.3;
    const pts = [
      new THREE.Vector3(-53.5, 0.08, -1.0),
      new THREE.Vector3(-45.2, 0.08, -2.8),
    ];
    for (const deg of [205, 235, 270, 305, 335, 0, 30, 65, 100, 135, 165]) {
      const rad = (deg * Math.PI) / 180;
      pts.push(new THREE.Vector3(rCX + Math.cos(rad) * R, 0.08, rCZ + Math.sin(rad) * R));
    }
    pts.push(new THREE.Vector3(-46.5, 0.08, 3.6));
    pts.push(new THREE.Vector3(-53.5, 0.08, 2.8));

    this.route = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.35);
    this.routeLength = this.route.getLength();

    // 2 Drop-off bay progress stops right beside Covered Drop-Off Area (-18.7, Z ~ -1.5 & +3.2)
    this.dropBayTs = [0.47, 0.51];
  }

  _buildSharedGeos() {
    this.wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12);
    this.wheelGeo.rotateZ(Math.PI / 2);
    this.tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
    this.glassMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.16, metalness: 0.55 });
    this.headLightMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 0.85 });
    this.busSignTex = createSignTex('SCHOOL BUS', '#facc15', '#111827');
    this.taxiSignTex = createSignTex('TAXI', '#ffffff', '#dc2626', '#dc2626');
  }

  _createVehicleMesh(spec) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.34, metalness: 0.22 });
    const roofMat = new THREE.MeshStandardMaterial({ color: spec.roof, roughness: 0.38, metalness: 0.18 });
    const isBus = spec.type === 'bus';

    // Lower body
    const lowerH = isBus ? 2.0 : spec.h * 0.56;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(spec.w, lowerH, spec.len), bodyMat);
    lower.position.y = 0.36 + lowerH / 2;
    g.add(lower);

    if (isBus) {
      // HK School Bus black waist stripe
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(spec.w + 0.04, 0.22, spec.len + 0.04),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
      );
      stripe.position.y = 1.28;
      g.add(stripe);

      // Windows
      const sideW = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.03, 0.78, spec.len * 0.78), this.glassMat);
      sideW.position.set(0, 1.85, -0.15);
      g.add(sideW);

      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 0.3, 0.15),
        new THREE.MeshBasicMaterial({ map: this.busSignTex })
      );
      sign.position.set(0, 2.52, spec.len * 0.38);
      g.add(sign);
    } else {
      // Car / Taxi / MPV upper cabin
      const cabLen = spec.len * 0.56;
      const cabH = spec.h * 0.48;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.9, cabH, cabLen), roofMat);
      cabin.position.set(0, 0.36 + lowerH + cabH / 2 - 0.04, -0.15);
      g.add(cabin);

      const winBand = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.92, cabH * 0.72, cabLen * 0.88), this.glassMat);
      winBand.position.set(0, 0.36 + lowerH + cabH / 2 - 0.03, -0.15);
      g.add(winBand);

      if (spec.type === 'taxi') {
        const taxiSign = new THREE.Mesh(
          new THREE.BoxGeometry(0.62, 0.2, 0.16),
          new THREE.MeshBasicMaterial({ map: this.taxiSignTex })
        );
        taxiSign.position.set(0, 0.36 + lowerH + cabH + 0.08, 0.1);
        g.add(taxiSign);
      }
    }

    // Headlights, Brake Lights (brighten when braking!) & Amber Hazard Lights
    const brakeMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0xef4444, emissiveIntensity: 0.25 });
    const hazardMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.1 });
    const halfW = spec.w * 0.36;
    const halfL = spec.len / 2 + 0.02;

    for (const sx of [-halfW, halfW]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.06), this.headLightMat);
      hl.position.set(sx, 0.76, halfL);
      g.add(hl);

      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.06), brakeMat);
      bl.position.set(sx, 0.76, -halfL);
      g.add(bl);

      const hzF = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.06), hazardMat);
      hzF.position.set(sx * 1.15, 0.92, halfL);
      g.add(hzF);

      const hzR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.06), hazardMat);
      hzR.position.set(sx * 1.15, 0.92, -halfL);
      g.add(hzR);
    }

    // 4 Shared-Geometry Wheels
    const wheels = [];
    const wx = spec.w * 0.48;
    const wz = spec.len * 0.31;
    for (const [x, z] of [[-wx, wz], [wx, wz], [-wx, -wz], [wx, -wz]]) {
      const w = new THREE.Mesh(this.wheelGeo, this.tireMat);
      w.position.set(x, 0.36, z);
      g.add(w);
      wheels.push(w);
    }

    this.gfGroup.add(g);
    return { group: g, wheels, brakeMat, hazardMat };
  }

  _buildFleet() {
    // Mobile: 4 vehicles (Bus, Red Taxi, White MPV, Silver Sedan); Desktop: all 7 vehicles
    const specs = this.isMobile ? VEHICLE_SPECS.slice(0, 4) : VEHICLE_SPECS;
    specs.forEach((spec, idx) => {
      const built = this._createVehicleMesh(spec);
      this.vehicles.push({
        spec,
        ...built,
        t: (idx / specs.length) * 0.92,
        speed: 0,
        maxSpeed: spec.type === 'bus' ? 5.6 : 6.8,
        bayT: this.dropBayTs[idx % this.dropBayTs.length],
        stopTimer: 0,
        stoppedThisLap: false,
        active: true,
      });
    });
  }

  _buildTrafficWarden() {
    // Friendly Traffic Warden standing beside Covered Drop-Off / Zebra Crossing holding a red "STOP 停" sign
    const g = new THREE.Group();
    g.position.set(-15.5, 0, 7.6);
    g.rotation.y = -Math.PI / 2;

    const vestMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 }); // High-vis yellow vest
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.65 });

    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.75, 10), darkMat);
    legs.position.y = 0.38;
    g.add(legs);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.58, 10), vestMat);
    torso.position.y = 1.02;
    g.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 10), skinMat);
    head.position.y = 1.44;
    g.add(head);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.155, 0.09, 10), darkMat);
    cap.position.y = 1.56;
    g.add(cap);

    // Waving right arm holding red "STOP 停" paddle
    this.wardenArm = new THREE.Group();
    this.wardenArm.position.set(0.22, 1.24, 0.08);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.75, 6), darkMat);
    pole.position.y = 0.32;
    this.wardenArm.add(pole);

    const paddle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.03, 16),
      new THREE.MeshBasicMaterial({ map: createStopPaddleTex() })
    );
    paddle.rotation.z = Math.PI / 2;
    paddle.position.y = 0.72;
    this.wardenArm.add(paddle);
    g.add(this.wardenArm);

    this.wardenGroup = g;
    this.gfGroup.add(g);
  }

  setSchedulePeriod(periodId) {
    this.periodId = periodId;
    const isBusy = periodId === 'MORNING' || periodId === 'DISMISSAL';

    // Busy (MORNING/DISMISSAL): full fleet stopping at Covered Drop-Off; Off-peak: 2 casual passing cars!
    this.vehicles.forEach((v, idx) => {
      const enabled = isBusy ? true : v.spec.type !== 'bus' && idx <= 2;
      v.active = enabled;
      v.group.visible = enabled;
      v.stopTimer = 0;
      v.stoppedThisLap = false;
    });
    if (this.wardenGroup) {
      this.wardenGroup.visible = isBusy;
    }
  }

  _triggerDropOffBubble(vehicle) {
    if (!this.npcManager) return;
    const isMorning = this.periodId === 'MORNING';
    const busLines = isMorning
      ? ['多謝校巴姨姨！', '排隊落校巴返課室啦！']
      : ['校巴嚟啦，排隊上車！', '拜拜同學，聽日見！'];
    const carLines = isMorning
      ? ['拜拜媽咪！', '爸爸放學見！']
      : ['媽咪我喺度呀！', '爸爸接我放學啦！'];

    // Pick a nearby student at G/F drop-off / lobby to speak the drop-off/pick-up bubble
    const pool = vehicle.spec.type === 'bus' ? busLines : carLines;
    const line = pool[Math.floor(Math.random() * pool.length)];
    for (const s of this.npcManager.students) {
      if (!s || !s.active || !s.root.visible) continue;
      if (s.root.position.y < 1.5 && s.root.position.x < 0 && s.root.position.z > -8 && s.root.position.z < 24) {
        if (s.bubbleTimer <= 0) {
          this.npcManager._say(s, line, 4.2);
          break;
        }
      }
    }
  }

  update(dt, elapsed) {
    const isBusy = this.periodId === 'MORNING' || this.periodId === 'DISMISSAL';
    const activeVehicles = this.vehicles.filter((v) => v.active);

    // Gentle traffic warden arm wave in busy periods
    if (this.wardenGroup?.visible && this.wardenArm) {
      this.wardenArm.rotation.z = -0.18 + Math.sin(elapsed * 3.6) * 0.24;
    }

    const playerPos = this.player.playerGroup.position;

    for (const v of activeVehicles) {
      // 1. Smart Anti-Tailgating Check against closest vehicle ahead along the loop
      let minHeadwayMeters = 999;
      for (const other of activeVehicles) {
        if (other === v) continue;
        let deltaT = other.t - v.t;
        if (deltaT < 0) deltaT += 1;
        const arcMeters = deltaT * this.routeLength;
        if (arcMeters < minHeadwayMeters) minHeadwayMeters = arcMeters;
      }

      let braking = false;
      let targetSpeed = v.maxSpeed;

      // Queueing distance thresholds: < 7.8m slow down, < 5.8m full stop (zero collisions!)
      if (minHeadwayMeters < 5.8) {
        targetSpeed = 0;
        braking = true;
      } else if (minHeadwayMeters < 8.5) {
        targetSpeed = v.maxSpeed * ((minHeadwayMeters - 5.8) / 2.7);
        braking = true;
      }

      // 2. Covered Drop-Off Stop during MORNING & DISMISSAL
      if (v.stopTimer > 0) {
        v.stopTimer -= dt;
        targetSpeed = 0;
        braking = true;
        // Flash amber hazard lights while loading/unloading students
        v.hazardMat.emissiveIntensity = Math.sin(elapsed * 10.0) > 0 ? 1.85 : 0.1;
      } else {
        v.hazardMat.emissiveIntensity = 0.1;
        if (isBusy && !v.stoppedThisLap) {
          const distToBay = Math.abs(v.t - v.bayT) * this.routeLength;
          if (distToBay < 1.2) {
            v.stoppedThisLap = true;
            v.stopTimer = 5.5 + Math.random() * 2.0;
            targetSpeed = 0;
            braking = true;
            const curP = this.route.getPointAt(v.t);
            if (!this.isMutedFn() && playerPos.distanceTo(curP) <= 25.0) {
              playSoftDoubleHonk();
            }
            this._triggerDropOffBubble(v);
          } else if (distToBay < 6.5 && v.t < v.bayT) {
            targetSpeed = Math.min(targetSpeed, v.maxSpeed * 0.45);
            braking = true;
          }
        }
      }

      // Smooth acceleration / deceleration
      v.speed = THREE.MathUtils.lerp(v.speed, targetSpeed, Math.min(1, dt * 4.5));
      v.brakeMat.emissiveIntensity = braking || v.speed < 0.4 ? 1.8 : 0.25;

      // Advance along spline
      if (v.speed > 0.02) {
        v.t = (v.t + (v.speed / this.routeLength) * dt) % 1;
        if (v.t < 0.15) v.stoppedThisLap = false;
        for (const w of v.wheels) {
          w.rotation.x += (v.speed / 0.36) * dt;
        }
      }

      const curPos = this.route.getPointAt(v.t);
      const lookPos = this.route.getPointAt((v.t + 0.012) % 1);
      v.group.position.copy(curPos);
      v.group.lookAt(lookPos.x, curPos.y, lookPos.z);

      // Lightweight player push-out so player never clips through moving cars/buses
      if (playerPos.y < 2.2) {
        const dx = playerPos.x - curPos.x;
        const dz = playerPos.z - curPos.z;
        const dist = Math.hypot(dx, dz);
        const safeR = v.spec.type === 'bus' ? 3.1 : 2.2;
        if (dist > 0.001 && dist < safeR) {
          playerPos.x = curPos.x + (dx / dist) * safeR;
          playerPos.z = curPos.z + (dz / dist) * safeR;
        }
      }
    }
  }
}
