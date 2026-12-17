import { CAMPUS_DIMS, CLASSROOM_SPECS } from './campusConfig.js';
import { PASSPORT_LANDMARKS } from './passport.js';

/**
 * Phase 5: RPG-Style Translucent Campus Mini Site Map (src/minimap.js)
 * - Pure HTML5 2D <canvas> (ZERO extra WebGL Draw Calls!)
 * - Auto-switches G/F vs 1/F basemap based on player.position.y
 * - Click to expand to centered translucent full-campus map; click again or ✕ to shrink
 * - Throttled ~15 FPS (60ms interval) redraw for silky mobile battery & CPU efficiency
 */

export class CampusMiniMap {
  constructor({ playerController, npcManager, passportSystem, questManager, trafficSystem, gameState, flagCeremony }) {
    this.player = playerController;
    this.npcManager = npcManager;
    this.passportSystem = passportSystem;
    this.questManager = questManager;
    this.trafficSystem = trafficSystem;
    this.gameState = gameState;
    this.flagCeremony = flagCeremony;

    this.isExpanded = false;
    this.isHidden = false;
    this._lastDrawMs = 0;

    // DOM bindings
    this.wrapEl = document.getElementById('minimap-wrap');
    this.canvas = document.getElementById('minimap-canvas');
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.floorBadgeEl = document.getElementById('minimap-floor-badge');
    this.closeBtn = document.getElementById('minimap-close-expand');
    this.hideBtn = document.getElementById('minimap-hide-btn');
    this.restoreBtn = document.getElementById('minimap-restore-btn');

    this._bindEvents();
    this._resizeCanvas();
    window.addEventListener('resize', () => this._resizeCanvas());
  }

  _bindEvents() {
    if (!this.wrapEl) return;

    // Stop pointer events from leaking to 3D canvas
    this.wrapEl.addEventListener('pointerdown', (e) => e.stopPropagation());

    // Click minimap body to toggle expanded full-campus map
    this.canvas?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setExpanded(!this.isExpanded);
    });

    this.closeBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setExpanded(false);
    });

    this.hideBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.setExpanded(false);
      this.isHidden = true;
      this.wrapEl.classList.add('hidden');
      this.restoreBtn?.classList.remove('hidden');
    });

    this.restoreBtn?.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.restoreBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.isHidden = false;
      this.wrapEl.classList.remove('hidden');
      this.restoreBtn.classList.add('hidden');
      this._resizeCanvas();
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.isExpanded) {
        this.setExpanded(false);
      }
    });
  }

  setExpanded(expanded) {
    const next = !!expanded;
    if (next && window.__wkfPanelManager) {
      window.__wkfPanelManager.register('minimapExpand', () => this.setExpanded(false));
      window.__wkfPanelManager.open('minimapExpand');
    }
    this.isExpanded = next;
    this.wrapEl?.classList.toggle('expanded', this.isExpanded);
    this.closeBtn?.classList.toggle('hidden', !this.isExpanded);
    this._resizeCanvas();
    this._lastDrawMs = 0; // Force immediate redraw
  }

  _resizeCanvas() {
    if (!this.canvas || !this.wrapEl) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.wrapEl.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width || 190));
    const h = Math.max(96, Math.round(rect.height || 150));
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.cssW = w;
    this.cssH = h;
    this.dpr = dpr;
  }

  // World (X: -57.5..+57.5, Z: -42.5..+42.5) -> Canvas (px, py) with subtle padding
  _w2c(wx, wz) {
    const pad = this.isExpanded ? 18 : 8;
    const innerW = this.cssW - pad * 2;
    const innerH = this.cssH - pad * 2;
    const nx = (wx + CAMPUS_DIMS.halfW) / CAMPUS_DIMS.width;
    const nz = (wz + CAMPUS_DIMS.halfD) / CAMPUS_DIMS.depth;
    return [pad + nx * innerW, pad + nz * innerH];
  }

  _rect(ctx, minX, minZ, maxX, maxZ, fill, stroke = null) {
    const [x1, y1] = this._w2c(minX, minZ);
    const [x2, y2] = this._w2c(maxX, maxZ);
    ctx.fillStyle = fill;
    ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
    }
  }

  _label(ctx, text, wx, wz, color = 'rgba(248,250,252,0.9)', size = null) {
    const [x, y] = this._w2c(wx, wz);
    const fs = size || (this.isExpanded ? 11 : 7.5);
    ctx.font = `700 ${fs}px "Noto Sans TC", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillText(text, x + 0.8, y + 0.8);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  _drawGFBasemap(ctx) {
    // Campus lawn base
    this._rect(ctx, -56, -41, 56, 41, 'rgba(34, 84, 52, 0.45)', 'rgba(148, 163, 184, 0.35)');

    // NW Northern Driveway loop
    this._rect(ctx, -49, -37.5, -12, -20.0, 'rgba(71, 85, 105, 0.82)');
    this._rect(ctx, -41, -32.0, -19, -25.5, 'rgba(34, 102, 58, 0.72)');

    // West Vehicular Roundabout (center -32, 1)
    const [rx, ry] = this._w2c(-32, 1);
    const [rxOut] = this._w2c(-32 + 15.5, 1);
    const [rxIn] = this._w2c(-32 + 8.0, 1);
    const rOut = Math.abs(rxOut - rx);
    const rIn = Math.abs(rxIn - rx);
    ctx.fillStyle = 'rgba(71, 85, 105, 0.88)';
    ctx.beginPath();
    ctx.arc(rx, ry, rOut, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(34, 110, 62, 0.85)';
    ctx.beginPath();
    ctx.arc(rx, ry, rIn, 0, Math.PI * 2);
    ctx.fill();

    // West Entry Road & SW Pedestrian Walkway
    this._rect(ctx, -56, -3, -44, 5, 'rgba(71, 85, 105, 0.85)');
    this._rect(ctx, -41, 14, -33, 39, 'rgba(203, 213, 225, 0.48)');

    // SE Red Track & Green Soccer Pitch (center X=35, Z=17)
    this._rect(ctx, 18.5, -3.5, 51.5, 37.5, 'rgba(185, 72, 62, 0.85)');
    this._rect(ctx, 24.5, 0.5, 45.5, 33.5, 'rgba(34, 150, 72, 0.92)', 'rgba(255,255,255,0.65)');
    // Grandstand West of track
    this._rect(ctx, 13.5, -3.5, 17.2, 23.5, 'rgba(148, 163, 184, 0.75)');

    // Central Covered Corridor + Covered Drop-Off + South Plaza + Grand Stairs
    this._rect(ctx, -16, -6, 1.5, 14, 'rgba(226, 232, 240, 0.45)');
    this._rect(ctx, -6, -32, 14, 16, 'rgba(241, 245, 249, 0.52)');
    this._rect(ctx, -24, 24, 2, 41, 'rgba(180, 96, 82, 0.58)');
    this._rect(ctx, -18, 22, -5, 34, 'rgba(250, 204, 21, 0.75)', '#fde047'); // Grand Stairs

    // Lift Core L1/L2 + G/F Admin Office
    this._rect(ctx, 1.5, 1.5, 9.8, 13.5, 'rgba(56, 189, 248, 0.65)', '#7dd3fc');
    this._rect(ctx, 1.5, 17.5, 12.0, 35.5, 'rgba(245, 158, 11, 0.55)');

    // NE Teaching Block G/F + Atrium Plaza + North Wing (Nurse/Multi-purpose)
    this._rect(ctx, 6.0, -17.5, 57.0, -10.0, 'rgba(148, 163, 184, 0.72)');
    this._rect(ctx, 12.0, -30.5, 48.0, -18.0, 'rgba(253, 230, 138, 0.42)');
    this._rect(ctx, 12.5, -40.5, 48.0, -31.2, 'rgba(244, 114, 182, 0.48)');

    // Labels
    this._label(ctx, '足球場', 35, 17);
    this._label(ctx, '迴旋處', -32, 1);
    this._label(ctx, '正門樓梯', -11.5, 29);
    this._label(ctx, '中庭廣場', 29, -24);
    if (this.isExpanded) {
      this._label(ctx, '北部車道', -30, -28.8);
      this._label(ctx, '行人通道', -37, 27);
      this._label(ctx, '上落客區', -11.5, 4);
      this._label(ctx, '升降機', 5.6, 7.5, '#e0f2fe');
      this._label(ctx, '校務處', 6.8, 26);
      this._label(ctx, '看台', 15.3, 10);
      this._label(ctx, '多用途室・護士室', 30, -35.8);
      this._label(ctx, '6 層教學樓 (G/F)', 31.5, -13.8);
    }
  }

  _draw1FBasemap(ctx) {
    // Open-air void background (darker translucent to clearly show 1/F open areas)
    this._rect(ctx, -56, -41, 56, 41, 'rgba(15, 23, 42, 0.35)', 'rgba(148, 163, 184, 0.3)');

    // Faint ghost outlines of G/F Football Pitch & Roundabout below
    this._rect(ctx, 24.5, 0.5, 45.5, 33.5, 'rgba(34, 150, 72, 0.22)');
    const [rx, ry] = this._w2c(-32, 1);
    const [rxOut] = this._w2c(-32 + 15.5, 1);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(rx, ry, Math.abs(rxOut - rx), 0, Math.PI * 2);
    ctx.stroke();

    // 1/F Main Lobby & Podium + Principal Office wing
    this._rect(ctx, -22, 13.5, 14.5, 24.6, 'rgba(226, 232, 240, 0.62)');
    this._rect(ctx, 2.5, 16.2, 11.4, 34.5, 'rgba(245, 158, 11, 0.62)');

    // 1/F Central Spine + Viewing Corridor + Lifts L1/L2
    this._rect(ctx, -6, -33.5, 14.4, 16, 'rgba(226, 232, 240, 0.58)');
    this._rect(ctx, 9.8, -10.5, 14.5, 24.2, 'rgba(56, 189, 248, 0.45)');
    this._rect(ctx, 1.5, 1.5, 9.8, 13.5, 'rgba(56, 189, 248, 0.72)', '#7dd3fc');

    // 1/F Grade 1 - Grade 6 Classrooms + South Corridor
    this._rect(ctx, 5.5, -10.4, 57.2, -6.8, 'rgba(226, 232, 240, 0.55)');
    for (const room of CLASSROOM_SPECS) {
      this._rect(ctx, room.minX, room.minZ, room.maxX, room.maxZ, 'rgba(96, 165, 250, 0.68)', '#dbeafe');
      if (this.isExpanded) {
        this._label(ctx, `G${room.grade}`, room.centerX, room.centerZ, '#ffffff', 10);
      }
    }

    // 1/F Atrium Ring Corridor + Dashed Open Void
    this._rect(ctx, 5.5, -31.5, 47.6, -17.2, 'rgba(226, 232, 240, 0.48)');
    const [vx1, vy1] = this._w2c(16, -27.5);
    const [vx2, vy2] = this._w2c(43, -20.5);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.fillRect(vx1, vy1, vx2 - vx1, vy2 - vy1);
    ctx.save();
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(vx1, vy1, vx2 - vx1, vy2 - vy1);
    ctx.restore();

    // 1/F North Cultural Wing: Library + STEM + Music/VA
    this._rect(ctx, 12.0, -40.5, 29.0, -31.0, 'rgba(167, 139, 250, 0.72)', '#ede9fe');
    this._rect(ctx, 29.2, -40.5, 48.0, -31.2, 'rgba(244, 114, 182, 0.62)', '#fce7f3');

    // Labels
    this._label(ctx, '圖書館', 20.5, -35.8);
    this._label(ctx, '中庭挑空', 29.5, -24.0, '#fde047');
    this._label(ctx, '一樓大堂', -11, 19);
    if (!this.isExpanded) {
      this._label(ctx, 'Grade 1–6', 31.5, -13.8);
    } else {
      this._label(ctx, '音樂・視藝室', 40.5, -35.8);
      this._label(ctx, '觀景走廊', 12.2, 10);
      this._label(ctx, '升降機', 5.6, 7.5, '#e0f2fe');
      this._label(ctx, '校長室・教員室', 7.0, 25.5);
    }
  }

  _drawMarkers(ctx, on1F, nowSec) {
    // 1. Uncollected Passport Star Emblems (flashing gold dots)
    if (this.gameState) {
      const collected = this.gameState.getState().passportStamps;
      const pulse = 0.65 + Math.sin(nowSec * 6.0) * 0.35;
      for (const lm of PASSPORT_LANDMARKS) {
        if ((lm.floor === '1F') !== on1F) continue;
        if (collected.includes(lm.id)) continue;
        const [mx, my] = this._w2c(lm.pos[0], lm.pos[2]);
        ctx.fillStyle = `rgba(250, 204, 21, ${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(mx, my, this.isExpanded ? 5.2 : 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // 2. Active NPC Quest Marker (bouncing yellow ! dot)
    if (this.questManager) {
      let qPos = null;
      if (this.questManager.activeQuest) {
        const aq = this.questManager.activeQuest;
        if (aq.template.id === 'find_bottle') {
          qPos = aq.stage === 'GO' ? aq.template.bottlePos : aq.giverNpc?.root?.position;
        } else {
          qPos = aq.template.targetPos;
        }
      } else if (this.questManager.offerNpc?.active) {
        qPos = this.questManager.offerNpc.root.position;
      }
      if (qPos && (qPos.y >= 2.2) === on1F) {
        const [qx, qy] = this._w2c(qPos.x, qPos.z);
        const bob = Math.sin(nowSec * 7) * 1.8;
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(qx, qy + bob, this.isExpanded ? 7.5 : 5.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#78350f';
        ctx.font = `900 ${this.isExpanded ? 10 : 7.5}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', qx, qy + bob + 0.5);
      }
    }

    // 2.5. Flagpole Platform Marker on G/F (X=22.8, Z=17.0 — pulses gold during ASSEMBLY!)
    if (!on1F) {
      const [fx, fy] = this._w2c(22.8, 17.0);
      const isAssembly = !!this.flagCeremony?.active;
      if (isAssembly) {
        const haloR = (this.isExpanded ? 11 : 7) + Math.sin(nowSec * 6.5) * 2.5;
        ctx.fillStyle = 'rgba(250, 204, 21, 0.45)';
        ctx.beginPath();
        ctx.arc(fx, fy, haloR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.font = `${this.isExpanded ? 14 : 10}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🚩', fx, fy);
    }

    // 3. Live Road Traffic (School Buses = yellow rectangles, Red Taxi = red dot, Private Cars = white/blue dots)
    if (!on1F && this.trafficSystem?.vehicles) {
      for (const v of this.trafficSystem.vehicles) {
        if (!v.active || !v.group.visible) continue;
        const vp = v.group.position;
        const [vx, vy] = this._w2c(vp.x, vp.z);
        if (v.spec.type === 'bus') {
          ctx.fillStyle = '#facc15';
          ctx.strokeStyle = '#111827';
          ctx.lineWidth = 1.2;
          const bw = this.isExpanded ? 11 : 7;
          const bh = this.isExpanded ? 7 : 4.5;
          ctx.fillRect(vx - bw / 2, vy - bh / 2, bw, bh);
          ctx.strokeRect(vx - bw / 2, vy - bh / 2, bw, bh);
        } else {
          ctx.fillStyle = v.spec.type === 'taxi' ? '#ef4444' : '#e0f2fe';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.arc(vx, vy, this.isExpanded ? 4.2 : 2.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    // 4. Nearby Active Teachers & Students (soft white micro-dots on current floor)
    if (this.npcManager) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
      const others = [...this.npcManager.teachers, ...this.npcManager.students];
      for (const npc of others) {
        if (!npc || !npc.active || !npc.root.visible) continue;
        const np = npc.root.position;
        if ((np.y >= 2.2) !== on1F) continue;
        const [nx, ny] = this._w2c(np.x, np.z);
        ctx.beginPath();
        ctx.arc(nx, ny, this.isExpanded ? 2.6 : 1.7, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Principal Marker (bright green dot + '校')
      const pr = this.npcManager.principal;
      if (pr && pr.active && pr.root.visible && (pr.root.position.y >= 2.2) === on1F) {
        const [px, py] = this._w2c(pr.root.position.x, pr.root.position.z);
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(px, py, this.isExpanded ? 7.0 : 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${this.isExpanded ? 9 : 6.5}px "Noto Sans TC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('校', px, py + 0.5);
      }
    }

    // 6. Protagonist Arrow + Translucent Forward FOV Cone
    const pp = this.player.playerGroup.position;
    const [px, py] = this._w2c(pp.x, pp.z);
    // In canvas (+X right, +Y south/+Z), world facingYaw has forward = (sin(yaw), cos(yaw))
    const heading = Math.atan2(Math.cos(this.player.facingYaw), Math.sin(this.player.facingYaw));

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(heading);

    // Translucent cyan forward FOV cone
    const coneLen = this.isExpanded ? 28 : 18;
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, coneLen);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, coneLen, -0.52, 0.52);
    ctx.closePath();
    ctx.fill();

    // Bright cyan-white directional player arrow
    const s = this.isExpanded ? 7.5 : 5.2;
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(s * 1.25, 0);
    ctx.lineTo(-s * 0.85, -s * 0.78);
    ctx.lineTo(-s * 0.45, 0);
    ctx.lineTo(-s * 0.85, s * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  update(nowMs) {
    if (this.isHidden || !this.ctx || !this.canvas) return;
    // Throttled ~15 FPS redraw (every 60ms) to keep mobile CPU super light
    if (nowMs - this._lastDrawMs < 60) return;
    this._lastDrawMs = nowMs;

    const p = this.player.playerGroup.position;
    const on1F = p.y >= 2.6;

    if (this.floorBadgeEl) {
      const label = on1F ? '1/F 一樓' : 'G/F 地下';
      if (this.floorBadgeEl.textContent !== label) this.floorBadgeEl.textContent = label;
    }

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, this.cssW, this.cssH);

    if (on1F) {
      this._draw1FBasemap(ctx);
    } else {
      this._drawGFBasemap(ctx);
    }
    this._drawMarkers(ctx, on1F, nowMs * 0.001);

    ctx.restore();
  }
}
