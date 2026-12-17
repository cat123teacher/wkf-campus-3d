import * as THREE from 'three';
import { playSoftChime } from './gameState.js';
import { getOverheadY } from './heightScale.js';

/**
 * NPC 隨機幫手小任務系統 (Phase 2)
 * - 1 active idle Teacher or Student gets a bouncing yellow ❗ Sprite at a time
 * - 3 rotating mini-quests (+15 ⭐ reward, 25s cooldown after completion)
 *   1. 送練習簿到校務處 (Teacher -> G/F General Office doorway)
 *   2. 看台尋回水樽 (Student -> glowing 3D blue bottle at SE Grandstand -> return to student)
 *   3. 陪同前往護士室 (Student -> G/F North Wing Nurse's Room doorway)
 * - Top-left compact quest tracker with directional arrow & abandon button
 */

const QUEST_TEMPLATES = [
  {
    id: 'deliver_books',
    giverType: 'teacher',
    title: '送練習簿到校務處',
    startBubble: '同學唔該幫我送疊練習簿去地下校務處！',
    activeText: '把練習簿送到地下層「校務處」門口',
    completeText: '已把練習簿送到校務處！（+15 ⭐）',
    targetPos: new THREE.Vector3(0.2, 0, 23.0),
  },
  {
    id: 'find_bottle',
    giverType: 'student',
    title: '看台尋回水樽',
    startBubble: '我個藍色水樽留咗喺東南看台，可以幫我搵返嗎？',
    activeText: '去東南「看台及休憩區」搵回藍色水樽',
    returnText: '已拾起藍色水樽！交還給剛才的同學',
    completeText: '多謝你幫我搵返水樽！（+15 ⭐）',
    bottlePos: new THREE.Vector3(18.2, 0, 10.0),
  },
  {
    id: 'escort_nurse',
    giverType: 'student',
    title: '陪同前往護士室',
    startBubble: '我個頭有啲暈，可以陪我去北翼護士室報到嗎？',
    activeText: '前往地下層北翼「護士室」門口報到',
    completeText: '已安全到達護士室報到！（+15 ⭐）',
    targetPos: new THREE.Vector3(32.0, 0, -29.8),
  },
];

function createExclamationSprite() {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(48, 48, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#78350f';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', 48, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  sprite.scale.set(0.68, 0.68, 1);
  sprite.visible = false;
  return sprite;
}

function createTargetBeacon() {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.9, 1.25, 28),
    new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  g.add(ring);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.75, 2.4, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beam.position.y = 1.25;
  g.add(beam);

  g.visible = false;
  return g;
}

function createBlueWaterBottle() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.36, 12),
    new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.15,
    })
  );
  body.position.y = 0.32;
  g.add(body);

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.075, 0.08, 10),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3 })
  );
  cap.position.y = 0.54;
  g.add(cap);

  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 0.52, 20),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
    })
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.05;
  g.add(glowRing);

  g.visible = false;
  return g;
}

export class CampusQuestManager {
  constructor({ scene, npcManager, playerController, gameState }) {
    this.scene = scene;
    this.npcManager = npcManager;
    this.player = playerController;
    this.gameState = gameState;

    this.questIndex = 0;
    this.cooldown = 3.0; // First quest appears 3s after load
    this.offerNpc = null;
    this.offerTemplate = null;

    this.activeQuest = null; // { template, giverNpc, stage: 'GO' | 'RETURN' }

    // 3D indicators
    this.markSprite = createExclamationSprite();
    this.scene.add(this.markSprite);

    this.targetBeacon = createTargetBeacon();
    this.scene.add(this.targetBeacon);

    this.bottleProp = createBlueWaterBottle();
    this.scene.add(this.bottleProp);

    // Reusable vector for directional compass arrow
    this._camFwd = new THREE.Vector3();

    // DOM elements
    this.trackerEl = document.getElementById('quest-tracker-bar');
    this.trackerTextEl = document.getElementById('quest-tracker-text');
    this.arrowEl = document.getElementById('quest-dir-arrow');
    this.btnAbandon = document.getElementById('btn-quest-abandon');
    this.toastEl = document.getElementById('discovery-toast');
    this.toastTitleEl = document.getElementById('discovery-toast-title');
    this.toastDescEl = document.getElementById('discovery-toast-desc');

    this.btnAbandon?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.abandonQuest();
    });
  }

  _pickIdleNpc(giverType) {
    const pool =
      giverType === 'teacher'
        ? this.npcManager.teachers.filter((n) => n && n.active && n.root.visible)
        : this.npcManager.students.filter((n) => n && n.active && n.root.visible);
    if (pool.length === 0) {
      // Fallback to any active visible NPC
      const fallback = [...this.npcManager.teachers, ...this.npcManager.students].filter(
        (n) => n && n.active && n.root.visible
      );
      if (fallback.length === 0) return null;
      return fallback[Math.floor(Math.random() * fallback.length)];
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  _spawnNextOffer() {
    const tpl = QUEST_TEMPLATES[this.questIndex % QUEST_TEMPLATES.length];
    const npc = this._pickIdleNpc(tpl.giverType);
    if (!npc) {
      this.cooldown = 4.0;
      return;
    }
    this.offerTemplate = tpl;
    this.offerNpc = npc;
    this.markSprite.visible = true;
  }

  acceptOffer() {
    if (!this.offerNpc || !this.offerTemplate || this.activeQuest) return;
    const tpl = this.offerTemplate;
    const npc = this.offerNpc;

    this.activeQuest = {
      template: tpl,
      giverNpc: npc,
      stage: 'GO',
    };
    this.offerNpc = null;
    this.offerTemplate = null;

    // Show NPC request speech bubble
    this.npcManager._say(npc, tpl.startBubble, 5.0);
    npc.pauseTimer = Math.max(npc.pauseTimer || 0, 4.0);
    playSoftChime(659.25, 880, 0.22);

    if (tpl.id === 'find_bottle') {
      this.bottleProp.position.copy(tpl.bottlePos);
      this.bottleProp.visible = true;
      this.targetBeacon.visible = false;
      this.markSprite.visible = false;
    } else {
      this.targetBeacon.position.copy(tpl.targetPos);
      this.targetBeacon.visible = true;
      this.bottleProp.visible = false;
      this.markSprite.visible = false;
    }

    this._updateTrackerUI(`任務：${tpl.activeText}`);
  }

  abandonQuest() {
    if (!this.activeQuest) return;
    this.activeQuest = null;
    this.targetBeacon.visible = false;
    this.bottleProp.visible = false;
    this.markSprite.visible = false;
    this.trackerEl?.classList.add('hidden');
    this.cooldown = 15.0;
  }

  _completeQuest() {
    if (!this.activeQuest) return;
    const tpl = this.activeQuest.template;
    this.activeQuest = null;
    this.targetBeacon.visible = false;
    this.bottleProp.visible = false;
    this.markSprite.visible = false;
    this.trackerEl?.classList.add('hidden');

    this.gameState.addStars(15);
    playSoftChime(784, 1568, 0.38);
    this.player.showBubble('🎉 完成幫忙任務！+15 ⭐', 3.2);

    if (this.toastEl && this.toastTitleEl && this.toastDescEl) {
      this.toastTitleEl.textContent = `🎉 任務完成：${tpl.title}`;
      this.toastDescEl.textContent = tpl.completeText;
      this.toastEl.classList.remove('hidden');
      setTimeout(() => this.toastEl?.classList.add('hidden'), 4200);
    }

    this.questIndex += 1;
    this.cooldown = 25.0;
  }

  _updateTrackerUI(text) {
    if (!this.trackerEl || !this.trackerTextEl) return;
    this.trackerTextEl.textContent = text;
    this.trackerEl.classList.remove('hidden');
  }

  /**
   * Returns interact candidate for the unified bottom-right interact button when near quest NPC.
   */
  getInteractCandidate(playerPos) {
    if (this.activeQuest) return null;
    if (!this.offerNpc || !this.offerNpc.active || !this.offerNpc.root.visible) return null;

    const np = this.offerNpc.root.position;
    if (Math.abs(playerPos.y - np.y) > 1.8) return null;
    const dist = Math.hypot(playerPos.x - np.x, playerPos.z - np.z);
    if (dist > 2.6) return null;

    return {
      id: 'quest-offer',
      dist,
      label: `❗ 接受幫忙：${this.offerTemplate.title}`,
      onInteract: () => this.acceptOffer(),
    };
  }

  update(dt, elapsed, camera, playerPos) {
    // Hide floating ❗ quest icon solemnly during Flag-Raising ASSEMBLY
    if (this.npcManager?.currentPeriod === 'ASSEMBLY') {
      this.markSprite.visible = false;
      return;
    }

    // 1. Cooldown & Spawn Next Quest Offer
    if (!this.activeQuest && !this.offerNpc) {
      this.cooldown -= dt;
      if (this.cooldown <= 0) {
        this._spawnNextOffer();
      }
      return;
    }

    // 2. Keep ❗ bouncing above offered NPC (or re-pick if NPC became inactive/hidden)
    if (!this.activeQuest && this.offerNpc) {
      if (!this.offerNpc.active || !this.offerNpc.root.visible) {
        this.offerNpc = null;
        this.offerTemplate = null;
        this.markSprite.visible = false;
        this.cooldown = 3.0;
        return;
      }
      const p = this.offerNpc.root.position;
      const markerBaseY = getOverheadY(this.offerNpc.actualHeight, this.offerNpc.tag ? 0.62 : 0.34);
      this.markSprite.position.set(p.x, p.y + markerBaseY + Math.sin(elapsed * 5.2) * 0.12, p.z);
      this.markSprite.visible = true;
      return;
    }

    // 3. Active Quest Progression
    if (this.activeQuest) {
      const { template, giverNpc, stage } = this.activeQuest;
      let goalPos = null;

      if (template.id === 'find_bottle') {
        if (stage === 'GO') {
          goalPos = template.bottlePos;
          this.bottleProp.rotation.y = elapsed * 2.2;
          this.bottleProp.children[0].position.y = 0.34 + Math.sin(elapsed * 4) * 0.06;
          if (
            Math.abs(playerPos.y - goalPos.y) <= 1.5 &&
            Math.hypot(playerPos.x - goalPos.x, playerPos.z - goalPos.z) <= 2.2
          ) {
            this.bottleProp.visible = false;
            this.activeQuest.stage = 'RETURN';
            playSoftChime(880, 1174.6, 0.25);
            this.player.showBubble('💧 搵到藍色水樽啦！', 2.6);
            this._updateTrackerUI(`任務：${template.returnText}`);
          }
        } else {
          // Return to giver NPC (if giver became hidden, complete immediately as courtesy)
          if (!giverNpc.active || !giverNpc.root.visible) {
            this._completeQuest();
            return;
          }
          goalPos = giverNpc.root.position;
          const giverMarkerY = getOverheadY(giverNpc.actualHeight, giverNpc.tag ? 0.62 : 0.34);
          this.markSprite.position.set(goalPos.x, goalPos.y + giverMarkerY + Math.sin(elapsed * 6) * 0.12, goalPos.z);
          this.markSprite.visible = true;
          if (
            Math.abs(playerPos.y - goalPos.y) <= 1.8 &&
            Math.hypot(playerPos.x - goalPos.x, playerPos.z - goalPos.z) <= 2.6
          ) {
            this.npcManager._say(giverNpc, '多謝你幫我搵返水樽！', 4.0);
            this._completeQuest();
            return;
          }
        }
      } else {
        // deliver_books or escort_nurse -> walk into glowing green target beacon
        goalPos = template.targetPos;
        this.targetBeacon.rotation.y = elapsed * 1.4;
        if (
          Math.abs(playerPos.y - goalPos.y) <= 1.5 &&
          Math.hypot(playerPos.x - goalPos.x, playerPos.z - goalPos.z) <= 2.4
        ) {
          this._completeQuest();
          return;
        }
      }

      // Update directional compass arrow pointing toward goalPos relative to camera forward
      if (goalPos && this.arrowEl && camera) {
        camera.getWorldDirection(this._camFwd);
        const camAngle = Math.atan2(this._camFwd.x, this._camFwd.z);
        const targetAngle = Math.atan2(goalPos.x - playerPos.x, goalPos.z - playerPos.z);
        const relAngle = camAngle - targetAngle;
        this.arrowEl.style.transform = `rotate(${(relAngle * 180) / Math.PI}deg)`;
      }
    }
  }
}
