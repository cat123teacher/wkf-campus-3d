import * as THREE from 'three';
import { playSoftChime } from './gameState.js';

/**
 * 星星換領輕量外觀配件商店 (Phase 2)
 * - 4 ultra-lightweight procedural accessories (castShadow = false)
 * - Attached directly to playerController.playerGroup so boy/girl swaps preserve equipped gear!
 * - Rainbow step trail uses a strict 20-particle object pool for silky mobile FPS
 */

export const ACCESSORY_CATALOG = [
  {
    id: 'backpack',
    name: '彩色小書包',
    icon: '🎒',
    cost: 15,
    desc: '色彩繽紛的小學書包，掛在主角背部一起探索校園。',
  },
  {
    id: 'sun_hat',
    name: '校園遮陽帽',
    icon: '🧢',
    cost: 20,
    desc: '清爽藍白校園運動鴨舌帽，晴天在操場玩耍最合適！',
  },
  {
    id: 'gold_medal',
    name: '冠軍金牌',
    icon: '🥇',
    cost: 25,
    desc: '閃閃發光的校運會冠軍金牌，掛於胸前配藍色絲帶。',
  },
  {
    id: 'rainbow_steps',
    name: '彩虹星星腳步',
    icon: '🌈',
    cost: 35,
    desc: '行路或跑步時腳底冒出彩色小星星特效（超輕量物件池）。',
  },
];

const RAINBOW_COLORS = [0xf43f5e, 0xf97316, 0xfacc15, 0x22c55e, 0x3b82f6, 0xa855f7];

export class CampusAccessorySystem {
  constructor({ scene, playerController, gameState }) {
    this.scene = scene;
    this.player = playerController;
    this.gameState = gameState;

    // Container inside playerGroup (survives switchPlayerCharacter & auto-scales with Grade 1-6 height & build!)
    this.attachGroup = new THREE.Group();
    this.player.playerGroup.add(this.attachGroup);

    this.meshes = {};
    this._buildProceduralAccessories();

    const syncAttachMetrics = (h, widthFactor = 1.0, depthFactor = 1.0) => {
      const ratio = (Number(h) || this.player.actualHeight || 1.28) / 1.28;
      const wf = Number(widthFactor) || this.player.widthFactor || 1.0;
      const df = Number(depthFactor) || this.player.depthFactor || 1.0;
      this.attachGroup.scale.setScalar(ratio);

      // Anti-clipping offsets for Slim / Standard / Chubby builds!
      if (this.meshes.backpack) {
        // Shift backpack slightly backward on chubby builds so it never sinks into the back
        this.meshes.backpack.position.z = -(df - 1.0) * 0.16;
        this.meshes.backpack.scale.set(1 + (wf - 1) * 0.35, 1, 1);
      }
      if (this.meshes.gold_medal) {
        this.meshes.gold_medal.position.z = (df - 1.0) * 0.13;
      }
      if (this.meshes.sun_hat) {
        this.meshes.sun_hat.scale.set(1 + (wf - 1) * 0.65, 1, 1 + (df - 1) * 0.65);
      }
    };
    syncAttachMetrics(this.player.actualHeight, this.player.widthFactor, this.player.depthFactor);
    this.player.onHeightChange = syncAttachMetrics;

    // Strict 20-particle object pool for rainbow step trail
    this.trailPool = [];
    this.trailIdx = 0;
    this.trailAccum = 0;
    this.lastPlayerPos = new THREE.Vector3().copy(this.player.playerGroup.position);
    this._createTrailPool();

    // DOM Elements
    this.modalEl = document.getElementById('shop-modal');
    this.gridEl = document.getElementById('shop-grid');
    this.starsEl = document.getElementById('shop-stars-balance');

    this._bindUI();
    this._syncEquippedVisuals();
    this._renderShopUI();

    this.gameState.subscribe(() => {
      this._syncEquippedVisuals();
      this._renderShopUI();
    });
  }

  _buildProceduralAccessories() {
    // 1. 彩色小書包 (Backpack on back, -Z in player local space since player faces +Z)
    const bag = new THREE.Group();
    const bagBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.27, 0.33, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.65 })
    );
    bagBody.position.set(0, 0.80, -0.15);
    bag.add(bagBody);

    const bagPocket = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.15, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.6 })
    );
    bagPocket.position.set(0, 0.72, -0.23);
    bag.add(bagPocket);

    const bagTop = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.06, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.55 })
    );
    bagTop.position.set(0, 0.97, -0.15);
    bag.add(bagTop);
    bag.visible = false;
    this.attachGroup.add(bag);
    this.meshes.backpack = bag;

    // 2. 校園遮陽帽 (Sun Cap on top of head)
    const hat = new THREE.Group();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.6 })
    );
    hat.add(dome);

    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.155, 0.16, 0.02, 14, 1, false, -Math.PI * 0.35, Math.PI * 0.7),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })
    );
    brim.position.set(0, 0.01, 0.06);
    hat.add(brim);

    const buttonTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
    );
    buttonTop.position.y = 0.145;
    hat.add(buttonTop);
    hat.position.set(0, 1.20, 0.01);
    hat.visible = false;
    this.attachGroup.add(hat);
    this.meshes.sun_hat = hat;

    // 3. 冠軍金牌 (Gold Medal hanging on chest, +Z)
    const medal = new THREE.Group();
    const ribbonMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55 });
    const leftRib = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.16, 0.015), ribbonMat);
    leftRib.position.set(-0.04, 0.94, 0.125);
    leftRib.rotation.z = -0.25;
    medal.add(leftRib);

    const rightRib = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.16, 0.015), ribbonMat);
    rightRib.position.set(0.04, 0.94, 0.125);
    rightRib.rotation.z = 0.25;
    medal.add(rightRib);

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.018, 16),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xd97706,
        emissiveIntensity: 0.35,
        roughness: 0.22,
        metalness: 0.8,
      })
    );
    disc.rotation.x = Math.PI / 2;
    disc.position.set(0, 0.84, 0.135);
    medal.add(disc);
    medal.visible = false;
    this.attachGroup.add(medal);
    this.meshes.gold_medal = medal;
  }

  _createTrailPool() {
    const geo = new THREE.OctahedronGeometry(0.07, 0);
    for (let i = 0; i < 20; i++) {
      const color = RAINBOW_COLORS[i % RAINBOW_COLORS.length];
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.trailPool.push({ mesh, life: 0, maxLife: 0.65, vy: 0 });
    }
  }

  _spawnTrailStar(x, y, z) {
    const p = this.trailPool[this.trailIdx];
    this.trailIdx = (this.trailIdx + 1) % this.trailPool.length;
    p.mesh.position.set(
      x + (Math.random() - 0.5) * 0.28,
      y + 0.08,
      z + (Math.random() - 0.5) * 0.28
    );
    p.mesh.scale.setScalar(1.0);
    p.mesh.material.opacity = 0.95;
    p.vy = 0.65 + Math.random() * 0.45;
    p.life = p.maxLife;
    p.mesh.visible = true;
  }

  _bindUI() {
    const openShop = (e) => {
      e.stopPropagation();
      window.__wkfPanelManager?.register('shop', () => this.modalEl?.classList.add('hidden'));
      window.__wkfPanelManager?.open('shop');
      this._renderShopUI();
      this.modalEl?.classList.remove('hidden');
    };

    document.getElementById('btn-shop')?.addEventListener('click', openShop);
    document.getElementById('star-counter-pill')?.addEventListener('click', openShop);

    document.getElementById('shop-modal-close')?.addEventListener('click', () => {
      this.modalEl?.classList.add('hidden');
    });
    this.modalEl?.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.modalEl.classList.add('hidden');
    });
  }

  _syncEquippedVisuals() {
    const equipped = this.gameState.getState().equippedAccessories;
    this.meshes.backpack.visible = equipped.includes('backpack');
    this.meshes.sun_hat.visible = equipped.includes('sun_hat');
    this.meshes.gold_medal.visible = equipped.includes('gold_medal');
    this.rainbowEnabled = equipped.includes('rainbow_steps');
  }

  _renderShopUI() {
    const state = this.gameState.getState();
    if (this.starsEl) this.starsEl.textContent = String(state.stars);
    if (!this.gridEl) return;

    this.gridEl.innerHTML = '';
    for (const item of ACCESSORY_CATALOG) {
      const unlocked = state.unlockedAccessories.includes(item.id);
      const equipped = state.equippedAccessories.includes(item.id);
      const canAfford = state.stars >= item.cost;

      const card = document.createElement('div');
      card.className = `shop-item-card ${equipped ? 'equipped' : ''}`;

      let btnText = `⭐ ${item.cost} 解鎖`;
      let btnClass = 'shop-action-btn';
      let disabled = false;

      if (unlocked) {
        btnText = equipped ? '✓ 已穿戴（點擊卸下）' : '穿戴配件';
        btnClass = equipped ? 'shop-action-btn equipped' : 'shop-action-btn equip';
      } else if (!canAfford) {
        btnText = `⭐ ${item.cost}（星星不足）`;
        disabled = true;
      }

      card.innerHTML = `
        <div class="shop-item-icon">${item.icon}</div>
        <div class="shop-item-info">
          <div class="shop-item-name">${item.name}</div>
          <div class="shop-item-desc">${item.desc}</div>
        </div>
        <button type="button" class="${btnClass}" ${disabled ? 'disabled' : ''}>${btnText}</button>
      `;

      const btn = card.querySelector('button');
      btn?.addEventListener('click', () => {
        if (unlocked) {
          this.gameState.toggleEquipAccessory(item.id);
          playSoftChime(740, 987, 0.16);
        } else if (this.gameState.spendStars(item.cost)) {
          this.gameState.unlockAccessory(item.id);
          this.gameState.toggleEquipAccessory(item.id);
          playSoftChime(659.25, 1318.5, 0.3);
        }
      });

      this.gridEl.appendChild(card);
    }
  }

  update(dt, elapsed) {
    // Sync attachment height with boy (1.30m) / girl (1.25m) & jump/sit offset!
    const heightAdj = this.player.gender === 'boy' ? 0.05 : 0;
    const modelOffsetY = this.player.model ? this.player.model.position.y : 0;
    this.attachGroup.position.y = modelOffsetY;
    this.meshes.sun_hat.position.y = 1.19 + heightAdj;
    this.meshes.backpack.position.y = heightAdj * 0.4;
    this.meshes.gold_medal.position.y = heightAdj * 0.45;

    // Rainbow step trail (object-pooled max 20 particles)
    const p = this.player.playerGroup.position;
    const moved = Math.hypot(p.x - this.lastPlayerPos.x, p.z - this.lastPlayerPos.z);
    this.lastPlayerPos.copy(p);

    if (this.rainbowEnabled && moved > 0.02) {
      this.trailAccum += moved;
      if (this.trailAccum >= 0.32) {
        this.trailAccum = 0;
        this._spawnTrailStar(p.x, p.y, p.z);
      }
    }

    for (const st of this.trailPool) {
      if (st.life <= 0) continue;
      st.life -= dt;
      if (st.life <= 0) {
        st.mesh.visible = false;
        continue;
      }
      st.mesh.position.y += st.vy * dt;
      st.mesh.rotation.y += 4.5 * dt;
      const ratio = st.life / st.maxLife;
      st.mesh.scale.setScalar(0.5 + ratio * 0.7);
      st.mesh.material.opacity = ratio;
    }
  }
}
