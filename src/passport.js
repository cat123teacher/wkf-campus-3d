import * as THREE from 'three';

/**
 * 「校園小偵探」8 大景點蓋印護照系統 (Phase 2)
 * - 8 lightweight rotating golden star emblems (castShadow = false) on G/F & 1/F
 * - Auto-collects within 1.8m: cheerful Web Audio chime + golden burst particles + 10 ⭐ + info toast
 * - 8-slot Passport modal + Canvas-rendered 「🏅 校園小小導賞員」 digital certificate download
 */

export const PASSPORT_LANDMARKS = [
  {
    id: 'pp_gate_stairs',
    floor: 'GF',
    floorTag: '地下 G/F',
    title: '正門斜大樓梯底',
    hint: '位於南面正門白色弧形門樓下方',
    desc: '王錦輝中小學最具代表性的 28 級斜大樓梯，每天早上迎接同學步向一樓主入口展覽大廳。',
    pos: [-11.5, 0, 35.2],
  },
  {
    id: 'pp_atrium_trophy',
    floor: 'GF',
    floorTag: '地下 G/F',
    title: '中庭獎盃展示櫃前',
    hint: '東北中庭廣場北側橘木玻璃獎盃櫃前',
    desc: '橘木玻璃獎盃櫃珍藏著同學於學術、體藝與創科比賽中贏得的金銀獎盃。',
    pos: [20.0, 0, -28.6],
  },
  {
    id: 'pp_atrium_center',
    floor: 'GF',
    floorTag: '地下 G/F',
    title: '東北中庭廣場中央',
    hint: '6 層教學樓北側、挑空玻璃天幕下方',
    desc: '寬闊明亮的中庭廣場，四周有綠化花槽與學生藝術掛旗，是小息最熱鬧的聚集地。',
    pos: [29.0, 0, -24.2],
  },
  {
    id: 'pp_gf_nurse',
    floor: 'GF',
    floorTag: '地下 G/F',
    title: '北翼護士室門口',
    hint: '東北中庭最北端北翼建築門口',
    desc: '貼心照顧同學健康的校內醫療與護理空間，駐校姑娘隨時提供協助。',
    pos: [32.0, 0, -29.8],
  },
  {
    id: 'pp_gf_dropoff',
    floor: 'GF',
    floorTag: '地下 G/F',
    title: '有蓋上落客區',
    hint: '西面汽車道迴旋處東側、中央走廊旁',
    desc: '連接大型汽車道迴旋處的有蓋上落客區，上學放學時風雨不改接送同學。',
    pos: [-12.5, 0, 4.0],
  },
  {
    id: 'pp_gf_soccer',
    floor: 'GF',
    floorTag: '地下 G/F',
    title: '東南草地足球場旁',
    hint: '東南角草地足球場與紅色跑道西側邊緣',
    desc: '40m × 20m 綠色草地足球場配 3 條磚紅色塑膠跑道，小息時同學最愛在這裡踢波賽跑。',
    pos: [19.5, 0, 16.0],
  },
  {
    id: 'pp_f1_library',
    floor: '1F',
    floorTag: '一樓 1/F',
    title: '小學圖書館入口',
    hint: '一樓北翼全落地玻璃圖書館正門',
    desc: '充滿自然採光的閱讀與學習資源中心，擺滿繪本、故事書與溫馨閱讀角。',
    pos: [20.5, 4.2, -31.8],
  },
  {
    id: 'pp_f1_viewing',
    floor: '1F',
    floorTag: '一樓 1/F',
    title: '足球場觀景走廊',
    hint: '一樓中央走廊東側玻璃欄杆觀景台',
    desc: '可從高處俯瞰整片東南草地足球場與跑道，為場上比賽的同學歡呼打氣！',
    pos: [12.8, 4.2, 12.0],
  },
];

let _ppAudioCtx = null;
function playPassportFanfare(isComplete = false) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!_ppAudioCtx) _ppAudioCtx = new AudioCtx();
    if (_ppAudioCtx.state === 'suspended') _ppAudioCtx.resume().catch(() => {});
    const ctx = _ppAudioCtx;
    const now = ctx.currentTime;
    const notes = isComplete ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [659.25, 880, 1174.66];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.085);
      gain.gain.setValueAtTime(0.001, now + i * 0.085);
      gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.085 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.085 + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.085);
      osc.stop(now + i * 0.085 + 0.35);
    });
  } catch {
    // Ignore audio errors
  }
}

export class CampusPassportSystem {
  constructor({ scene, gfGroup, f1Group, gameState, getPlayerName }) {
    this.scene = scene;
    this.gfGroup = gfGroup;
    this.f1Group = f1Group;
    this.gameState = gameState;
    this.getPlayerName = getPlayerName;

    this.emblems = [];
    this.burstParticles = [];
    this._toastTimer = null;

    // DOM elements
    this.btnOpen = document.getElementById('btn-passport');
    this.badgeCountEl = document.getElementById('passport-count');
    this.modalEl = document.getElementById('passport-modal');
    this.gridEl = document.getElementById('passport-grid');
    this.progressEl = document.getElementById('passport-progress-text');
    this.certBtnEl = document.getElementById('btn-open-cert');
    this.certModalEl = document.getElementById('cert-modal');
    this.certCanvasEl = document.getElementById('cert-canvas');
    this.toastEl = document.getElementById('discovery-toast');
    this.toastTitleEl = document.getElementById('discovery-toast-title');
    this.toastDescEl = document.getElementById('discovery-toast-desc');

    this._createEmblems();
    this._createBurstPool();
    this._bindUI();
    this._syncUI();

    this.gameState.subscribe(() => this._syncUI());
  }

  _createEmblems() {
    const starGeo = new THREE.OctahedronGeometry(0.32, 0);
    const ringGeo = new THREE.RingGeometry(0.58, 0.78, 24);

    for (const lm of PASSPORT_LANDMARKS) {
      const g = new THREE.Group();
      g.position.set(lm.pos[0], lm.pos[1], lm.pos[2]);

      const starMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.75,
        roughness: 0.22,
        metalness: 0.55,
        transparent: true,
        opacity: 1.0,
      });
      const starMesh = new THREE.Mesh(starGeo, starMat);
      starMesh.position.y = 1.25;
      starMesh.scale.set(1, 1.35, 0.45);
      g.add(starMesh);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = 0.04;
      g.add(ringMesh);

      const parent = lm.floor === '1F' ? this.f1Group : this.gfGroup;
      parent.add(g);
      this.emblems.push({ lm, group: g, starMesh, starMat, ringMesh, ringMat });
    }
  }

  _createBurstPool() {
    const geo = new THREE.OctahedronGeometry(0.09, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 1 });
    for (let i = 0; i < 16; i++) {
      const mesh = new THREE.Mesh(geo, mat.clone());
      mesh.visible = false;
      this.scene.add(mesh);
      this.burstParticles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.9,
      });
    }
  }

  _spawnBurst(x, y, z) {
    for (let i = 0; i < this.burstParticles.length; i++) {
      const p = this.burstParticles[i];
      const angle = (i / this.burstParticles.length) * Math.PI * 2;
      p.mesh.position.set(x, y + 1.1, z);
      p.vel.set(Math.cos(angle) * (1.8 + Math.random()), 2.4 + Math.random() * 1.6, Math.sin(angle) * (1.8 + Math.random()));
      p.life = p.maxLife;
      p.mesh.visible = true;
      p.mesh.material.opacity = 1;
    }
  }

  _bindUI() {
    this.btnOpen?.addEventListener('click', (e) => {
      e.stopPropagation();
      window.__wkfPanelManager?.register('passport', () => this.modalEl?.classList.add('hidden'));
      window.__wkfPanelManager?.open('passport');
      this._syncUI();
      this.modalEl?.classList.remove('hidden');
    });

    document.getElementById('passport-modal-close')?.addEventListener('click', () => {
      this.modalEl?.classList.add('hidden');
    });
    this.modalEl?.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.modalEl.classList.add('hidden');
    });

    this.certBtnEl?.addEventListener('click', () => {
      this.modalEl?.classList.add('hidden');
      this.openCertificate();
    });

    document.getElementById('cert-modal-close')?.addEventListener('click', () => {
      this.certModalEl?.classList.add('hidden');
    });
    document.getElementById('btn-download-cert')?.addEventListener('click', () => {
      this._downloadCertificate();
    });
  }

  _syncUI() {
    const collected = this.gameState.getState().passportStamps;
    const count = collected.length;
    const total = PASSPORT_LANDMARKS.length;

    if (this.badgeCountEl) this.badgeCountEl.textContent = `${count}/${total}`;
    if (this.progressEl) this.progressEl.textContent = `已收集 ${count} / ${total} 個校園印章`;
    if (this.certBtnEl) {
      this.certBtnEl.classList.toggle('hidden', count < total);
    }

    // Update 3D emblem appearance (collected -> translucent gentle glow)
    for (const item of this.emblems) {
      const isDone = collected.includes(item.lm.id);
      item.starMat.opacity = isDone ? 0.28 : 1.0;
      item.starMat.emissiveIntensity = isDone ? 0.2 : 0.78;
      item.ringMat.opacity = isDone ? 0.16 : 0.65;
    }

    // Render 8-slot Passport grid
    if (this.gridEl) {
      this.gridEl.innerHTML = '';
      for (const lm of PASSPORT_LANDMARKS) {
        const isDone = collected.includes(lm.id);
        const card = document.createElement('div');
        card.className = `passport-slot ${isDone ? 'stamped' : ''}`;
        card.innerHTML = `
          <div class="passport-slot-top">
            <span class="passport-floor-tag">${lm.floorTag}</span>
            <span class="passport-stamp-mark">${isDone ? '🏅 已蓋印' : '🔒 未探索'}</span>
          </div>
          <div class="passport-slot-title">${lm.title}</div>
          <div class="passport-slot-hint">${isDone ? lm.desc : `線索：${lm.hint}`}</div>
        `;
        this.gridEl.appendChild(card);
      }
    }
  }

  _showDiscoveryToast(lm) {
    if (!this.toastEl || !this.toastTitleEl || !this.toastDescEl) return;
    this.toastTitleEl.textContent = `⭐ 收集景點印章：${lm.title}（+10 ⭐）`;
    this.toastDescEl.textContent = lm.desc;
    this.toastEl.classList.remove('hidden');
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toastEl?.classList.add('hidden');
    }, 4500);
  }

  openCertificate() {
    if (!this.certModalEl || !this.certCanvasEl) return;
    this._renderCertificateCanvas();
    this.certModalEl.classList.remove('hidden');
  }

  _renderCertificateCanvas() {
    const c = this.certCanvasEl;
    if (!c) return;
    c.width = 960;
    c.height = 660;
    const ctx = c.getContext('2d');

    // Warm cream diploma paper background
    const bg = ctx.createLinearGradient(0, 0, 960, 660);
    bg.addColorStop(0, '#fffdf5');
    bg.addColorStop(1, '#fef3c7');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 960, 660);

    // Royal navy & gold double border
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 14;
    ctx.strokeRect(24, 24, 912, 612);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 4;
    ctx.strokeRect(42, 42, 876, 576);

    // Header school title
    ctx.fillStyle = '#1e3a8a';
    ctx.font = 'bold 26px "Noto Sans TC", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('香港浸會大學附屬學校王錦輝中小學', 480, 112);

    ctx.fillStyle = '#b45309';
    ctx.font = 'bold 46px "Noto Sans TC", system-ui, sans-serif';
    ctx.fillText('🏅 校園小小導賞員 獎狀', 480, 184);

    // Recipient name (self-entered or generic fallback)
    const rawName = (this.getPlayerName?.() || '').trim();
    const displayName = rawName || '小小導賞員';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 44px "Noto Sans TC", system-ui, sans-serif';
    ctx.fillText(displayName, 480, 282);

    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(290, 304);
    ctx.lineTo(670, 304);
    ctx.stroke();

    // Description
    ctx.fillStyle = '#334155';
    ctx.font = '600 24px "Noto Sans TC", system-ui, sans-serif';
    ctx.fillText('成功完成 3D 校園探索任務，集齊全校 8 大景點印章！', 480, 368);
    ctx.fillText('特頒此狀，以資鼓勵。', 480, 412);

    // Gold Seal Badge
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(480, 512, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px "Noto Sans TC", system-ui, sans-serif';
    ctx.fillText('8 / 8', 480, 506);
    ctx.font = 'bold 16px "Noto Sans TC", system-ui, sans-serif';
    ctx.fillText('全校達標', 480, 532);

    // Date footer
    const today = new Date();
    const dateStr = `${today.getFullYear()} 年 ${today.getMonth() + 1} 月 ${today.getDate()} 日`;
    ctx.fillStyle = '#64748b';
    ctx.font = '600 18px "Noto Sans TC", system-ui, sans-serif';
    ctx.fillText(`HKBUAS WKF 3D 校園漫遊 · ${dateStr}`, 480, 594);
  }

  _downloadCertificate() {
    const c = this.certCanvasEl;
    if (!c) return;
    const trigger = (href, revoke = false) => {
      const a = document.createElement('a');
      a.href = href;
      a.download = 'wkf-campus-certificate.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      if (revoke) setTimeout(() => URL.revokeObjectURL(href), 4000);
    };
    if (c.toBlob) {
      c.toBlob((blob) => {
        if (!blob) return;
        trigger(URL.createObjectURL(blob), true);
      }, 'image/png');
    } else {
      trigger(c.toDataURL('image/png'), false);
    }
  }

  update(dt, elapsed, playerPos) {
    // 1. Animate rotating golden star emblems & auto-collect within 1.8m
    const collected = this.gameState.getState().passportStamps;
    for (const item of this.emblems) {
      item.starMesh.rotation.y = elapsed * 2.1;
      item.starMesh.position.y = 1.22 + Math.sin(elapsed * 3.2 + item.lm.pos[0]) * 0.14;
      const pulse = 1 + Math.sin(elapsed * 3.8) * 0.08;
      item.ringMesh.scale.set(pulse, pulse, 1);

      if (collected.includes(item.lm.id)) continue;

      const dx = playerPos.x - item.lm.pos[0];
      const dy = playerPos.y - item.lm.pos[1];
      const dz = playerPos.z - item.lm.pos[2];
      if (Math.abs(dy) <= 1.5 && Math.hypot(dx, dz) <= 1.8) {
        const added = this.gameState.collectPassportStamp(item.lm.id, 10);
        if (added) {
          const allDone = this.gameState.getState().passportStamps.length >= PASSPORT_LANDMARKS.length;
          playPassportFanfare(allDone);
          this._spawnBurst(item.lm.pos[0], item.lm.pos[1], item.lm.pos[2]);
          this._showDiscoveryToast(item.lm);
          if (allDone) {
            setTimeout(() => this.openCertificate(), 900);
          }
        }
      }
    }

    // 2. Update golden burst particles
    for (const p of this.burstParticles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 6.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.y += 6 * dt;
      p.mesh.material.opacity = Math.max(0, p.life / p.maxLife);
    }
  }
}
